from email.headerregistry import Address
from email.message import EmailMessage
from html import escape
import smtplib
import ssl

from flask import current_app


def send_acceptance_email(submission):
    send_decision_email(
        submission,
        'Abstract Acceptance Notification – 3rd International Agri-Life and Bioresource Sciences Symposium',
        f"Dear {submission.author},\n\n"
        "Warm greetings from the Symposium Secretariat!\n\n"
        "We are pleased to inform you that your abstract has been accepted "
        "for oral/poster presentation at the 3rd International Agri-Life and "
        "Bioresource Sciences Symposium.\n\n"
        f"Research Title:\n{submission.research_title}\n\n"
        "Congratulations! We look forward to your contribution to the symposium.\n\n"
        "Please note that completion of registration and payment is required "
        "for your paper to be included in the Book of Abstracts and to qualify "
        "for consideration for the Annals of Tropical Research (ATR) Special "
        "Issue. Manuscripts for the special issue will remain subject to the "
        "journal’s peer-review process and editorial approval.\n\n"
        "Kindly log in to the official symposium portal to view your submission "
        "status and access further updates.\n\n"
        "We look forward to welcoming you to the symposium!\n\n"
        "Sincerely,\n\n"
        "Symposium Secretariat\n"
        "3rd International Agri-Life and Bioresource Sciences Symposium"
    )

def send_rejection_email(submission, reason):
    author = submission.author.strip()
    last_name = (
        author.split(',', 1)[0].strip()
        if ',' in author
        else author.split()[-1] if author.split() else ''
    )
    research_title = submission.research_title

    plain_body = (
        f"Dear Mr./Ms. {last_name},\n\n"
        "Warm greetings from the Symposium Secretariat!\n\n"
        "Thank you for submitting your research abstract to the 3rd "
        "International Agri-Life and Bioresource Sciences Symposium.\n\n"
        "After careful evaluation by the Review Committee, we regret to inform "
        "you that your submitted abstract entitled:\n\n"
        f'"{research_title}"\n\n'
        "has not been accepted for presentation at the symposium.\n\n"
        "We sincerely appreciate your interest and the time and effort you "
        "invested in your submission. We encourage you to continue pursuing "
        "your research endeavors and hope to have the opportunity to welcome "
        "you to our future academic activities.\n\n"
        "Thank you for your understanding and continued interest in the symposium.\n\n"
        "Sincerely,\n\n"
        "Symposium Secretariat\n"
        "3rd International Agri-Life and Bioresource Sciences Symposium"
    )

    html_body = (
        "<html><body>"
        f"<p>Dear Mr./Ms. {escape(last_name)},</p>"
        "<p>Warm greetings from the Symposium Secretariat!</p>"
        "<p>Thank you for submitting your research abstract to the 3rd "
        "International Agri-Life and Bioresource Sciences Symposium.</p>"
        "<p>After careful evaluation by the Review Committee, we regret to inform "
        "you that your submitted abstract entitled:</p>"
        f"<p>&ldquo;{escape(research_title)}&rdquo;</p>"
        "<p><mark><strong>has not been accepted for presentation at the symposium.</strong></mark></p>"
        "<p>We sincerely appreciate your interest and the time and effort you "
        "invested in your submission. We encourage you to continue pursuing "
        "your research endeavors and hope to have the opportunity to welcome "
        "you to our future academic activities.</p>"
        "<p>Thank you for your understanding and continued interest in the symposium.</p>"
        "<p>Sincerely,</p>"
        "<p>Symposium Secretariat<br>"
        "3rd International Agri-Life and Bioresource Sciences Symposium</p>"
        "</body></html>"
    )

    send_decision_email(
        submission,
        'Abstract Evaluation Result – 3rd International Agri-Life and Bioresource Sciences Symposium',
        plain_body,
        html_body
    )


def send_payment_confirmation_email(submission):
    author = submission.author.strip()
    last_name = (
        author.split(',', 1)[0].strip()
        if ',' in author
        else author.split()[-1] if author.split() else ''
    )

    plain_body = (
        f"Dear Mr./Ms. {last_name},\n\n"
        "Warm greetings from the Symposium Secretariat!\n\n"
        "We are pleased to inform you that your registration payment for the "
        "3rd International Agri-Life and Bioresource Sciences Symposium has "
        "been successfully received and verified.\n\n"
        "Thank you for completing your registration. We look forward to "
        "welcoming you to the symposium!\n\n"
        "Sincerely,\n\n"
        "Symposium Secretariat\n"
        "3rd International Agri-Life and Bioresource Sciences Symposium"
    )

    html_body = (
        "<html><body>"
        f"<p>Dear Mr./Ms. {escape(last_name)},</p>"
        "<p>Warm greetings from the Symposium Secretariat!</p>"
        "<p>We are pleased to inform you that your registration payment for the "
        "3rd International Agri-Life and Bioresource Sciences Symposium has "
        "been successfully received and verified.</p>"
        "<p>Thank you for completing your registration. We look forward to "
        "welcoming you to the symposium!</p>"
        "<p>Sincerely,</p>"
        "<p>Symposium Secretariat<br>"
        "3rd International Agri-Life and Bioresource Sciences Symposium</p>"
        "</body></html>"
    )

    send_decision_email(
        submission,
        'Registration Payment Confirmation – 3rd IALBSS',
        plain_body,
        html_body
    )


def send_payment_rejection_email(submission):
    author = submission.author.strip()
    last_name = (
        author.split(',', 1)[0].strip()
        if ',' in author
        else author.split()[-1] if author.split() else ''
    )

    plain_body = (
        f"Dear Mr./Ms. {last_name},\n\n"
        "Warm greetings from the Symposium Secretariat!\n\n"
        "We regret to inform you that your submitted registration payment "
        "could not be successfully verified.\n\n"
        "Kindly review your payment submission and take the necessary action "
        "by uploading a valid proof of payment through the symposium portal "
        "for verification.\n\n"
        "Should you have any questions or concerns, please feel free to "
        "contact the Symposium Secretariat.\n\n"
        "Thank you for your understanding and cooperation.\n\n"
        "Sincerely,\n\n"
        "Symposium Secretariat\n"
        "3rd International Agri-Life and Bioresource Sciences Symposium"
    )

    html_body = (
        "<html><body>"
        f"<p>Dear Mr./Ms. {escape(last_name)},</p>"
        "<p>Warm greetings from the Symposium Secretariat!</p>"
        "<p>We regret to inform you that your submitted registration payment "
        "could not be successfully verified.</p>"
        "<p>Kindly review your payment submission and take the necessary action "
        "by uploading a valid proof of payment through the symposium portal "
        "for verification.</p>"
        "<p>Should you have any questions or concerns, please feel free to "
        "contact the Symposium Secretariat.</p>"
        "<p>Thank you for your understanding and cooperation.</p>"
        "<p>Sincerely,</p>"
        "<p>Symposium Secretariat<br>"
        "3rd International Agri-Life and Bioresource Sciences Symposium</p>"
        "</body></html>"
    )

    send_decision_email(
        submission,
        'Payment Verification Unsuccessful – 3rd IALBSS',
        plain_body,
        html_body
    )


def send_decision_email(submission, subject, body, html_body=None):
    config = current_app.config
    sender = config.get('MAIL_FROM')
    if not sender:
        raise ValueError('MAIL_FROM or MAIL_USERNAME is required')

    message = EmailMessage()
    message['From'] = Address(config['MAIL_FROM_NAME'], addr_spec=sender)
    message['To'] = Address(addr_spec=submission.email_address.strip())
    message['Subject'] = subject
    message.set_content(body)
    if html_body:
        message.add_alternative(html_body, subtype='html')

    port = config['MAIL_PORT']
    context = ssl.create_default_context()
    smtp_class = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP
    options = {'context': context} if port == 465 else {}
    with smtp_class(config['MAIL_SERVER'], port, timeout=10, **options) as smtp:
        if port != 465:
            smtp.starttls(context=context)
        if config.get('MAIL_USERNAME'):
            smtp.login(config['MAIL_USERNAME'], config['MAIL_PASSWORD'] or '')
        smtp.send_message(message)
