from datetime import datetime, date
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def _to_date(value):
    """Convert str / datetime / date to a date, or None if empty/unparseable."""
    if not value:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return datetime.strptime(str(value).strip()[:10], '%Y-%m-%d').date()
    except ValueError:
        return None


def _to_str(value):
    """Return an ISO 'YYYY-MM-DD' string when parseable, else the raw string or None."""
    d = _to_date(value)
    if d:
        return d.isoformat()
    return str(value) if value else None


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.Enum('user', 'master', 'admin', 'evaluator'), nullable=False, default='user')
    created_at = db.Column(db.DateTime, server_default=db.func.now())

    def to_dict(self):
        return {
            "id": self.id,
            "full_name": self.full_name,
            "email": self.email,
            "role": self.role,
            "created_at": self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class Track(db.Model):
    __tablename__ = 'tracks'
    track_id = db.Column(db.Integer, primary_key=True)
    track_no = db.Column(db.SmallInteger, nullable=False, unique=True)
    track_name = db.Column(db.String(255), nullable=False)


class EvaluatorAssignment(db.Model):
    __tablename__ = 'evaluators'
    evaluator_id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False, unique=True)
    track_id = db.Column(db.Integer, db.ForeignKey('tracks.track_id'), nullable=False, index=True)
    created_at = db.Column(db.DateTime, nullable=False, server_default=db.func.now())


class AbstractSubmission(db.Model):
    __tablename__ = 'abstract_submissions'
    id = db.Column(db.Integer, primary_key=True)
    sender_id = db.Column(db.Integer, nullable=False)
    user_id = db.Column(db.Integer, nullable=False)
    track_id = db.Column(db.Integer, db.ForeignKey('tracks.track_id'), index=True)
    selected_track = db.Column(db.String(255), nullable=False)
    specific_track = db.Column(db.String(255), nullable=False)
    research_title = db.Column(db.String(500), nullable=False)
    author = db.Column(db.String(255), nullable=False)
    co_author = db.Column(db.Text, nullable=True)
    presenter = db.Column(db.String(255), nullable=False)
    email_address = db.Column(db.String(100), nullable=False)
    university_agency = db.Column(db.String(255), nullable=False)
    address = db.Column(db.String(255), nullable=True)
    phone_number = db.Column(db.String(20), nullable=True)
    presentation_type = db.Column(db.String(50), nullable=True)
    abstract = db.Column(db.Text, nullable=False)
    keywords = db.Column(db.String(255), nullable=False)
    abstract_drive_view_url = db.Column(db.String(500), nullable=True)
    abstract_drive_download_url = db.Column(db.String(500), nullable=True)
    status = db.Column(db.String(50), nullable=False, default='pending')
    created_at = db.Column(db.DateTime, server_default=db.func.now())

    def to_dict(self):
        return {
            'id': self.id,
            'sender_id': self.sender_id,
            'user_id': self.user_id,
            'selected_track': self.selected_track,
            'specific_track': self.specific_track,
            'research_title': self.research_title,
            'author': self.author,
            'co_author': self.co_author,
            'presenter': self.presenter,
            'email_address': self.email_address,
            'university_agency': self.university_agency,
            'address': self.address,
            'phone_number': self.phone_number,
            'presentation_type': self.presentation_type,
            'abstract': self.abstract,
            'keywords': self.keywords,
            'abstract_drive_view_url': self.abstract_drive_view_url,
            'abstract_drive_download_url': self.abstract_drive_download_url,
            'status': self.status,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class AbstractSubmissionRequest(db.Model):
    __tablename__ = 'abstract_submission_requests'
    sender_id = db.Column(db.Integer, primary_key=True)
    idempotency_key = db.Column(db.String(36), primary_key=True)
    payload_hash = db.Column(db.String(64), nullable=False)
    response = db.Column(db.JSON, nullable=True)


class AbstractPaymentProof(db.Model):
    __tablename__ = 'abstract_payment_proofs'
    submission_id = db.Column(db.Integer, primary_key=True)
    stored_name = db.Column(db.String(32), nullable=True)
    drive_file_id = db.Column(db.String(255), nullable=True)
    original_name = db.Column(db.String(255), nullable=False)
    uploaded_at = db.Column(db.DateTime, server_default=db.func.now(), nullable=False)

    payment_status = db.Column(
        db.Enum('pending', 'accepted', 'rejected'), nullable=False, server_default='pending'
    )
    review_reason = db.Column(db.Text, nullable=True)
    reviewer_id = db.Column(db.Integer, nullable=True)
    review_email_sent_at = db.Column(db.DateTime, nullable=True)

    def review_data(self):
        if self.payment_status == 'pending':
            return None
        return {
            'status': self.payment_status,
            'reason': self.review_reason or '',
            'email_status': 'sent' if self.review_email_sent_at else 'pending',
        }


class AbstractEvaluatorDecision(db.Model):
    __tablename__ = 'abstract_evaluator_decisions'
    submission_id = db.Column(db.Integer, primary_key=True)
    evaluator_id = db.Column(db.Integer, nullable=False)
    evaluator_name = db.Column(db.String(100), nullable=True)
    status = db.Column(db.Enum('accepted', 'rejected'), nullable=False)


class AbstractAcceptanceEmail(db.Model):
    __tablename__ = 'abstract_acceptance_emails'
    submission_id = db.Column(db.Integer, primary_key=True)
    sent_at = db.Column(db.DateTime, nullable=True)


class AbstractRejectionEmail(db.Model):
    __tablename__ = 'abstract_rejection_emails'
    submission_id = db.Column(db.Integer, primary_key=True)
    reason = db.Column(db.Text, nullable=False)
    sent_at = db.Column(db.DateTime, nullable=True)


class SUC(db.Model):
    __tablename__ = 'sucs_agency'
    id = db.Column(db.Integer, primary_key=True)
    region = db.Column(db.String(100), nullable=False)
    name = db.Column(db.String(255), nullable=False, unique=True)
    abbreviation = db.Column(db.String(50), nullable=True)
    type = db.Column(db.String(50), nullable=True)
    is_active = db.Column(db.Boolean, default=True)

    def to_dict(self):
        return {
            'id': self.id,
            'region': self.region,
            'name': self.name,
            'abbreviation': self.abbreviation,
            'type': self.type,
            'is_active': self.is_active
        }


class PasswordResetCode(db.Model):
    __tablename__ = 'password_reset_codes'
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(100), nullable=False, index=True)
    code = db.Column(db.String(6), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    used = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, server_default=db.func.now())


class PageVisibility(db.Model):
    __tablename__ = 'page_visibility'
    page_slug = db.Column(db.String(100), primary_key=True)
    status = db.Column(db.Enum('Published', 'Draft'), nullable=False)


class PageContent(db.Model):
    """Stores individual editable fields for each page."""
    __tablename__ = 'page_content'
    id = db.Column(db.Integer, primary_key=True)
    page_slug = db.Column(db.String(100), nullable=False)
    section_key = db.Column(db.String(100), nullable=False)
    field_key = db.Column(db.String(100), nullable=False)
    field_value = db.Column(db.Text, nullable=True)
    field_type = db.Column(db.String(50), default='text')  # 'text', 'html', 'url', 'image'
    updated_at = db.Column(db.DateTime, server_default=db.func.now(), onupdate=db.func.now())
    updated_by = db.Column(db.Integer, nullable=True)

    __table_args__ = (
        db.UniqueConstraint('page_slug', 'section_key', 'field_key', name='unique_field'),
        db.Index('idx_page_slug', 'page_slug'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'page_slug': self.page_slug,
            'section_key': self.section_key,
            'field_key': self.field_key,
            'field_value': self.field_value,
            'field_type': self.field_type,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None,
            'updated_by': self.updated_by
        }


class PageContentItem(db.Model):
    """Stores list-style content (announcements, bullet lists, etc.) as JSON."""
    __tablename__ = 'page_content_items'
    id = db.Column(db.Integer, primary_key=True)
    page_slug = db.Column(db.String(100), nullable=False)
    section_key = db.Column(db.String(100), nullable=False)
    item_order = db.Column(db.Integer, default=0)
    item_data = db.Column(db.JSON, nullable=True)
    is_active = db.Column(db.Boolean, default=True)
    updated_at = db.Column(db.DateTime, server_default=db.func.now(), onupdate=db.func.now())

    __table_args__ = (
        db.Index('idx_page_section', 'page_slug', 'section_key'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'page_slug': self.page_slug,
            'section_key': self.section_key,
            'item_order': self.item_order,
            'item_data': self.item_data,
            'is_active': self.is_active
        }


class ContentAuditLog(db.Model):
    """Tracks all content changes made by super admins."""
    __tablename__ = 'content_audit_log'
    id = db.Column(db.Integer, primary_key=True)
    admin_id = db.Column(db.Integer, nullable=False)
    page_slug = db.Column(db.String(100))
    action = db.Column(db.String(50))  # 'create', 'update', 'delete'
    field_key = db.Column(db.String(100))
    old_value = db.Column(db.Text)
    new_value = db.Column(db.Text)
    created_at = db.Column(db.DateTime, server_default=db.func.now())

    def to_dict(self):
        return {
            'id': self.id,
            'admin_id': self.admin_id,
            'page_slug': self.page_slug,
            'action': self.action,
            'field_key': self.field_key,
            'old_value': self.old_value,
            'new_value': self.new_value,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class Event(db.Model):
    __tablename__ = 'events'
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(500), nullable=False)
    description = db.Column(db.Text, nullable=True)
    date = db.Column(db.String(50), nullable=True)
    end_date = db.Column(db.String(50), nullable=True)
    submission_deadline = db.Column(db.String(50), nullable=True)

    is_submission_open = db.Column(db.Boolean, default=True, nullable=False)

    location = db.Column(db.String(255), nullable=True)
    category = db.Column(db.String(100), nullable=False, default='Announcement')
    status = db.Column(db.Enum('Draft', 'Published'), nullable=False, default='Draft')
    featured = db.Column(db.Boolean, default=False)
    item_order = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, server_default=db.func.now())
    updated_at = db.Column(db.DateTime, server_default=db.func.now(), onupdate=db.func.now())
    created_by = db.Column(db.Integer, nullable=True)

    @property
    def is_deadline_passed(self):
        deadline = _to_date(self.submission_deadline)
        if not deadline:
            return False
        return datetime.now().date() > deadline

    @property
    def can_accept_submissions(self):
        return (
            self.is_submission_open
            and not self.is_deadline_passed
        )

    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'description': self.description,
            'date': _to_str(self.date),
            'endDate': _to_str(self.end_date),
            'submission_deadline': _to_str(self.submission_deadline),
            'is_submission_open': self.is_submission_open,
            'is_deadline_passed': self.is_deadline_passed,
            'can_accept_submissions': self.can_accept_submissions,
            'location': self.location,
            'category': self.category,
            'status': self.status,
            'featured': self.featured,
            'order': self.item_order,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None,
            'created_by': self.created_by,
        }

class AbstractTrackChange(db.Model):
    __tablename__ = 'abstract_track_changes'
    id = db.Column(db.Integer, primary_key=True)
    submission_id = db.Column(
        db.Integer, db.ForeignKey('abstract_submissions.id', ondelete='CASCADE'), nullable=False, index=True,
    )
    evaluator_id = db.Column(db.Integer, nullable=False, index=True)
    original_track_id = db.Column(db.Integer)
    original_track = db.Column(db.String(255), nullable=False)
    original_sub_track = db.Column(db.String(255), nullable=False)
    proposed_track_id = db.Column(db.Integer, nullable=False)
    proposed_track = db.Column(db.String(255), nullable=False)
    proposed_sub_track = db.Column(db.String(255), nullable=False)
    reason = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(16), nullable=False, default='pending')
    created_at = db.Column(db.DateTime, nullable=False, server_default=db.func.now())
    decided_at = db.Column(db.DateTime)
    decided_by = db.Column(db.Integer)
    sent_at = db.Column(db.DateTime)

    def review_data(self):
        return {
            'id': self.id,
            'submission_id': self.submission_id,
            'original_track': self.original_track,
            'original_sub_track': self.original_sub_track,
            'proposed_track': self.proposed_track,
            'proposed_sub_track': self.proposed_sub_track,
            'reason': self.reason,
            'status': self.status,
            'decided_at': self.decided_at.isoformat() + 'Z' if self.decided_at else None,
            'email_status': ('sent' if self.sent_at else 'pending') if self.status == 'approved' else None,
        }
