import json
from datetime import datetime, timezone
from pathlib import Path

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from models import AbstractSubmission, AbstractTrackChange, Track, User, db
from .evaluation import assigned_submissions, deliver_notification
from utils.acceptance_email import send_decision_email
from utils.decorators import evaluator_required, master_required


track_changes_bp = Blueprint('track_changes', __name__)
SUB_TRACKS = json.loads((Path(__file__).resolve().parents[1] / 'scientific_tracks.json').read_text(encoding='utf-8'))


def locked_submission(query, submission_id):
    return query.filter(AbstractSubmission.id == submission_id).populate_existing().with_for_update().one_or_none()


@track_changes_bp.post('/api/evaluator/submissions/<int:submission_id>/track-changes')
@evaluator_required
def suggest_track_change(submission_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(detail='Enter a track, sub-track, and reason.'), 400

    name, sub_track, reason = (data.get(field) for field in ('track', 'sub_track', 'reason'))
    if not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 2000:
        return jsonify(detail='Enter a reason of 1 to 2,000 characters.'), 400
    if not isinstance(name, str) or sub_track not in SUB_TRACKS.get(name, ()):
        return jsonify(detail='Choose a valid track and sub-track.'), 400

    track = Track.query.filter_by(track_name=name).one_or_none()
    if track is None:
        return jsonify(detail='This track is unavailable.'), 400
    submission = locked_submission(assigned_submissions(), submission_id)
    if submission is None:
        return jsonify(detail='Submission not found.'), 404
    if submission.status != 'pending':
        return jsonify(detail='Only pending submissions can be reassigned.'), 409
    if (submission.track_id, submission.specific_track.strip()) == (track.track_id, sub_track.strip()):
        return jsonify(detail='Choose a different track or sub-track.'), 400

    pending = AbstractTrackChange.query.filter_by(
        submission_id=submission_id, status='pending',
    ).with_for_update().first()
    if pending:
        return jsonify(detail='This submission already has a pending track-change request.'), 409

    change = AbstractTrackChange(
        submission_id=submission_id, evaluator_id=int(get_jwt_identity()),
        original_track_id=submission.track_id, original_track=submission.selected_track,
        original_sub_track=submission.specific_track, proposed_track_id=track.track_id,
        proposed_track=track.track_name, proposed_sub_track=sub_track, reason=reason.strip(),
    )
    db.session.add(change)
    db.session.commit()
    return jsonify(change.review_data()), 201


@track_changes_bp.get('/api/master/track-changes')
@master_required
def list_track_changes():
    rows = db.session.query(
        AbstractTrackChange, AbstractSubmission.research_title, User.full_name,
    ).join(
        AbstractSubmission, AbstractSubmission.id == AbstractTrackChange.submission_id,
    ).outerjoin(
        User, User.id == AbstractTrackChange.evaluator_id,
    ).order_by(AbstractTrackChange.id.desc()).all()
    response = jsonify(changes=[
        dict(change.review_data(), research_title=title, evaluator_name=name)
        for change, title, name in rows
    ])
    response.headers['Cache-Control'] = 'no-store'
    return response


@track_changes_bp.post('/api/master/submissions/<int:submission_id>/track-changes/<int:change_id>')
@master_required
def decide_track_change(submission_id, change_id):
    data = request.get_json(silent=True)
    decision = data.get('decision') if isinstance(data, dict) else None
    if decision not in ('approved', 'rejected'):
        return jsonify(detail='Choose approve or reject.'), 400

    submission = locked_submission(AbstractSubmission.query, submission_id)
    if submission is None:
        return jsonify(detail='Submission not found.'), 404
    change = AbstractTrackChange.query.filter_by(
        id=change_id, submission_id=submission_id,
    ).with_for_update().one_or_none()
    if change is None:
        return jsonify(detail='Track-change request not found.'), 404
    if change.status not in ('pending', decision):
        return jsonify(detail='This request already has a decision.'), 409

    if change.status == 'pending':
        if decision == 'approved':
            original = (change.original_track_id, change.original_track, change.original_sub_track)
            current = (submission.track_id, submission.selected_track, submission.specific_track)
            if submission.status != 'pending' or current != original:
                return jsonify(detail='The submission changed after this request. Reject it to close it.'), 409
            track = db.session.get(Track, change.proposed_track_id)
            if track is None or track.track_name != change.proposed_track:
                return jsonify(detail='The proposed track is unavailable. Reject this request to close it.'), 409
            submission.track_id = change.proposed_track_id
            submission.selected_track = change.proposed_track
            submission.specific_track = change.proposed_sub_track

        change.status = decision
        change.decided_at = datetime.now(timezone.utc).replace(tzinfo=None)
        change.decided_by = int(get_jwt_identity())
        db.session.commit()

    if decision == 'approved':
        submission = locked_submission(AbstractSubmission.query, submission_id)
        if submission is None:
            return jsonify(detail='Submission not found.'), 404
        change = AbstractTrackChange.query.filter_by(id=change_id).populate_existing().with_for_update().one()
        review = change.review_data()
        delivery = deliver_notification(
            submission, change, 'email_status',
            lambda row: send_decision_email(
                row, 'Scientific track updated',
                f'Your submission "{row.research_title}" was reassigned.\n\n'
                f'Previous track: {change.original_track}\n'
                f'Previous sub-track: {change.original_sub_track}\n\n'
                f'New track: {change.proposed_track}\n'
                f'New sub-track: {change.proposed_sub_track}\n',
            ),
        )
        review['email_status'] = delivery.get_json()['email_status']
        return jsonify(review)
    return jsonify(change.review_data())

