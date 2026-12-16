from datetime import datetime, timezone
import smtplib

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_jwt_extended import get_jwt_identity
from sqlalchemy.orm import load_only
from models import AbstractAcceptanceEmail, AbstractEvaluatorDecision, AbstractPaymentProof, AbstractRejectionEmail, AbstractSubmission, AbstractTrackChange, EvaluatorAssignment, Track, User, db
from utils.acceptance_email import send_acceptance_email, send_rejection_email
from utils.decorators import evaluator_required, master_required, super_admin_required
from utils.evaluator_report_pdf import generate_evaluator_report_pdf

evaluation_bp = Blueprint('evaluation', __name__)

REVIEW_FIELDS = (
    'id', 'research_title', 'author', 'co_author', 'university_agency',
    'selected_track', 'specific_track', 'presentation_type',
    'keywords', 'status', 'created_at', 'abstract_drive_view_url',
    'abstract_drive_download_url',
)


def assigned_track_filter():
    return db.session.query(EvaluatorAssignment.evaluator_id).filter(
        EvaluatorAssignment.user_id == int(get_jwt_identity()),
        EvaluatorAssignment.track_id == AbstractSubmission.track_id,
    ).exists()


def assigned_submissions():
    return AbstractSubmission.query.filter(assigned_track_filter())


@evaluation_bp.get('/api/evaluator/submissions')
@evaluator_required
def list_submissions():
    evaluator_id = int(get_jwt_identity())
    assignment = EvaluatorAssignment.query.filter_by(user_id=evaluator_id).one_or_none()
    assigned_track_id = assignment.track_id if assignment else None
    history = AbstractTrackChange.query.filter_by(evaluator_id=evaluator_id).order_by(
        AbstractTrackChange.id.desc(),
    ).all()
    by_submission = {}
    for change in history:
        by_submission.setdefault(change.submission_id, []).append(change.review_data())
    rows = decision_query().filter(
        assigned_track_filter() | AbstractSubmission.id.in_(by_submission),
    ).all()
    return submission_list_response(rows, evaluator_history=by_submission, assigned_track_id=assigned_track_id)


@evaluation_bp.get('/api/master/submissions')
@master_required
def list_master_submissions():
    rows = decision_query().add_entity(AbstractEvaluatorDecision).add_columns(User.full_name).outerjoin(
        AbstractEvaluatorDecision, AbstractEvaluatorDecision.submission_id == AbstractSubmission.id,
    ).outerjoin(User, User.id == AbstractEvaluatorDecision.evaluator_id).all()
    tracks = dict(db.session.query(Track.track_id, Track.track_name).order_by(Track.track_no).all())
    return submission_list_response(rows, tracks=tracks)


def submission_list_response(rows, *, tracks=None, evaluator_history=None, assigned_track_id=None):
    track_names = tracks if tracks is not None else dict(db.session.query(Track.track_id, Track.track_name).all()) if rows else {}
    submissions = []
    for submission, acceptance, rejection, *attribution in rows:
        row = submission.to_dict()
        entry = {field: row[field] for field in REVIEW_FIELDS}
        entry['track_id'] = submission.track_id
        entry['track_name'] = track_names.get(submission.track_id)
        if attribution:
            decision, evaluator_name = attribution
            if decision and decision.status == submission.status:
                entry['evaluator_name'] = evaluator_name or decision.evaluator_name
        if submission.status == 'accepted' and acceptance is not None:
            entry['acceptance_email'] = 'sent' if acceptance.sent_at else 'pending'
        if submission.status == 'rejected' and rejection is not None:
            entry['rejection_email'] = 'sent' if rejection.sent_at else 'pending'
            entry['rejection_reason'] = rejection.reason
        if evaluator_history is not None:
            entry['assigned'] = assigned_track_id is not None and submission.track_id == assigned_track_id
            entry['track_changes'] = evaluator_history.get(submission.id, [])
            if not entry['assigned']:
                entry.pop('abstract_drive_view_url')
                entry.pop('abstract_drive_download_url')
        submissions.append(entry)
    payload = {'submissions': submissions}
    if tracks is not None:
        payload['tracks'] = [{'track_id': track_id, 'track_name': name} for track_id, name in tracks.items()]
    response = jsonify(payload)
    response.headers['Cache-Control'] = 'no-store'
    return response


@evaluation_bp.post('/api/master/submissions/export')
@master_required
def export_master_submissions():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({'detail': 'Export filters are required.'}), 400

    status = data.get('status')
    track = data.get('track')
    specific_track = data.get('specific_track')
    if status not in ('all', 'pending', 'accepted', 'rejected'):
        return jsonify({'detail': 'Choose all, pending, accepted, or rejected submissions.'}), 400
    if any(value is not None and not isinstance(value, str) for value in (track, specific_track)):
        return jsonify({'detail': 'Track and sub-track filters must be text.'}), 400
    if (track and len(track) > 255) or (specific_track and len(specific_track) > 255):
        return jsonify({'detail': 'Track and sub-track filters are too long.'}), 400

    query = AbstractSubmission.query
    if status != 'all':
        query = query.filter(AbstractSubmission.status == status)
    if track:
        query = query.filter(AbstractSubmission.selected_track == track)
    if specific_track:
        query = query.filter(AbstractSubmission.specific_track == specific_track)
    submissions = query.order_by(
        AbstractSubmission.created_at.desc(),
        AbstractSubmission.id.desc(),
    ).all()
    if not submissions:
        return jsonify({'detail': 'No submissions match the selected filters.'}), 404

    pdf = generate_evaluator_report_pdf(submissions, status, track, specific_track, title="Master Submissions Report")
    response = send_file(
        pdf,
        mimetype='application/pdf',
        as_attachment=False,
        download_name='master-submissions.pdf',
    )
    response.headers['Cache-Control'] = 'no-store'
    return response


@evaluation_bp.get('/api/evaluator/submissions/<int:submission_id>/abstract')
@evaluator_required
def get_abstract_text(submission_id):
    submission = assigned_submissions().filter_by(id=submission_id).one_or_none()
    if submission is None:
        return jsonify({'detail': 'Submission not found.'}), 404
    response = jsonify({'abstract': submission.abstract})
    response.headers['Cache-Control'] = 'no-store'
    return response


def decision_query():
    return db.session.query(AbstractSubmission, AbstractAcceptanceEmail, AbstractRejectionEmail).outerjoin(
        AbstractAcceptanceEmail,
        AbstractAcceptanceEmail.submission_id == AbstractSubmission.id,
    ).outerjoin(
        AbstractRejectionEmail,
        AbstractRejectionEmail.submission_id == AbstractSubmission.id,
    ).order_by(AbstractSubmission.created_at.desc(), AbstractSubmission.id.desc())


@evaluation_bp.get('/api/admin/abstract-summary')
@super_admin_required
def abstract_summary():
    counts = {'pending': 0, 'accepted': 0, 'rejected': 0}
    months = {}
    rows = db.session.query(AbstractSubmission.status, AbstractSubmission.created_at).filter(
        AbstractSubmission.status.in_(tuple(counts)),
    )
    for status, created_at in rows:
        counts[status] += 1
        if isinstance(created_at, datetime):
            month = created_at.strftime('%Y-%m')
            months[month] = months.get(month, 0) + 1
    response = jsonify({'counts': counts, 'months': months})
    response.headers['Cache-Control'] = 'no-store'
    return response


@evaluation_bp.get('/api/master/abstract-decisions')
@master_required
def list_decisions():
    rows = (
        decision_query()
        .add_entity(AbstractPaymentProof)
        .add_entity(AbstractEvaluatorDecision)
        .add_columns(User.full_name)
        .outerjoin(AbstractPaymentProof, AbstractPaymentProof.submission_id == AbstractSubmission.id)
        .outerjoin(AbstractEvaluatorDecision, AbstractEvaluatorDecision.submission_id == AbstractSubmission.id)
        .outerjoin(User, User.id == AbstractEvaluatorDecision.evaluator_id)
        .filter(AbstractSubmission.status.in_(('pending', 'accepted', 'rejected')))
        .options(load_only(
            AbstractSubmission.id,
            AbstractSubmission.research_title,
            AbstractSubmission.author,
            AbstractSubmission.email_address,
            AbstractSubmission.status,
            AbstractSubmission.created_at,
        ))
        .all()
    )
    decisions = []
    for submission, acceptance, rejection, proof, evaluation, evaluator_name in rows:
        notification = {'accepted': acceptance, 'rejected': rejection}.get(submission.status)
        sent_at = notification.sent_at if notification else None
        # MySQL can return a legacy zero DATETIME as a string.
        sent_at = sent_at if isinstance(sent_at, datetime) else None
        decided_by = None
        if evaluation and evaluation.status == submission.status:
            decided_by = evaluator_name or evaluation.evaluator_name
        decisions.append({
            'id': submission.id,
            'research_title': submission.research_title,
            'author': submission.author,
            'email_address': submission.email_address,
            'status': submission.status,
            'created_at': submission.created_at.isoformat() if isinstance(submission.created_at, datetime) else None,
            'evaluator_name': decided_by,
            'rejection_reason': rejection.reason if rejection and submission.status == 'rejected' else None,
            'email_status': 'sent' if sent_at else 'pending' if notification else 'untracked',
            'email_sent_at': sent_at.replace(tzinfo=timezone.utc).isoformat() if sent_at else None,
            'payment_proof': {
                'filename': proof.original_name,
                'review': proof.review_data(),
            } if proof else None,
        })
    response = jsonify({'decisions': decisions})
    response.headers['Cache-Control'] = 'no-store'
    return response


@evaluation_bp.post('/api/evaluator/submissions/<int:submission_id>/accept')
@evaluator_required
def accept_submission(submission_id):
    return accept_and_notify(submission_id)


def record_evaluator_decision(submission_id, status):
    evaluator = db.session.get(User, int(get_jwt_identity()))
    db.session.merge(AbstractEvaluatorDecision(
        submission_id=submission_id,
        evaluator_id=evaluator.id,
        evaluator_name=evaluator.full_name,
        status=status,
    ))


def accept_and_notify(submission_id):
    updated = assigned_submissions().filter_by(id=submission_id, status='pending').update(
        {'status': 'accepted'}, synchronize_session=False
    )
    if updated:
        record_evaluator_decision(submission_id, 'accepted')
        notification = db.session.get(AbstractAcceptanceEmail, submission_id)
        if notification is None:
            db.session.add(AbstractAcceptanceEmail(submission_id=submission_id))
        db.session.commit()
    else:
        db.session.rollback()

    submission = assigned_submissions().filter_by(id=submission_id).one_or_none()
    if submission is None:
        return jsonify({'detail': 'Submission not found.'}), 404
    if submission.status != 'accepted':
        return jsonify({
            'detail': 'This submission already has a decision.',
            'status': submission.status,
        }), 409

    notification = AbstractAcceptanceEmail.query.filter_by(
        submission_id=submission_id
    ).with_for_update().one_or_none()
    return deliver_notification(submission, notification, 'acceptance_email', send_acceptance_email)


def deliver_notification(submission, notification, field, send):
    status = submission.status
    if notification is None:
        return jsonify({'status': status})
    if notification.sent_at:
        return jsonify({'status': status, field: 'sent'})

    try:
        send(submission)
    except (OSError, smtplib.SMTPException, ValueError) as error:
        db.session.rollback()
        current_app.logger.warning(
            'Decision email failed for submission %s (%s)', submission.id, type(error).__name__
        )
        return jsonify({'status': status, field: 'pending'})

    notification.sent_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.session.commit()
    return jsonify({'status': status, field: 'sent'})


@evaluation_bp.put('/api/evaluator/submissions/<int:submission_id>/status')
@evaluator_required
def decide_submission(submission_id):
    data = request.get_json(silent=True)
    status = data.get('status') if isinstance(data, dict) else None
    if status not in ('accepted', 'rejected'):
        return jsonify({'detail': 'Choose accepted or rejected.'}), 400

    if status == 'accepted':
        return accept_and_notify(submission_id)

    reason = data.get('reason')
    if reason is not None and (not isinstance(reason, str) or not reason.strip() or len(reason.strip()) > 2000):
        return jsonify({'detail': 'Enter a rejection reason of 1 to 2,000 characters.'}), 400

    if reason is not None:
        updated = assigned_submissions().filter_by(id=submission_id, status='pending').update(
            {'status': 'rejected'}, synchronize_session=False
        )
        if updated:
            record_evaluator_decision(submission_id, 'rejected')
            notification = db.session.get(AbstractRejectionEmail, submission_id)
            if notification is None:
                db.session.add(AbstractRejectionEmail(submission_id=submission_id, reason=reason.strip()))
            db.session.commit()
        else:
            db.session.rollback()

    submission = assigned_submissions().filter_by(id=submission_id).one_or_none()
    if submission is None:
        return jsonify({'detail': 'Submission not found.'}), 404
    if submission.status == 'pending' and reason is None:
        return jsonify({'detail': 'A rejection reason is required.'}), 400
    if submission.status != 'rejected':
        return jsonify({
            'detail': 'This submission already has a decision.',
            'status': submission.status,
        }), 409

    notification = AbstractRejectionEmail.query.filter_by(
        submission_id=submission_id
    ).with_for_update().one_or_none()
    return deliver_notification(
        submission, notification, 'rejection_email',
        lambda row: send_rejection_email(row, notification.reason),
    )
