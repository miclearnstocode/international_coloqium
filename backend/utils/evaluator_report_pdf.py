import re
import unicodedata
from datetime import datetime
from html import escape
from io import BytesIO
from itertools import groupby

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import Flowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _cell(value, style):
    text = "—" if value is None or value == "" else str(value)
    return Paragraph("<br/>".join(escape(line) for line in text.splitlines()), style)


def _normalized_group_value(value):
    return _display_group_value(value, "").casefold()


def _natural_sort_key(value):
    parts = re.split(r"(\d+)", _normalized_group_value(value))
    return tuple((1, int(part)) if part.isdigit() else (0, part) for part in parts if part)


def _display_group_value(value, fallback):
    text = unicodedata.normalize("NFKC", value or fallback)
    text = "".join(character for character in text if unicodedata.category(character) != "Cf")
    return " ".join(text.split())


class CenteredGroupHeading(Flowable):
    def __init__(self, text):
        super().__init__()
        self.text = text
        self.font_name = "Helvetica-Bold"
        self.font_size = 7.5
        self.leading = 9
        self.color = colors.HexColor("#28650C")
        self.lines = []

    def wrap(self, avail_width, avail_height):
        self.width = avail_width
        self.lines = []
        current_line = ""
        for word in self.text.split():
            candidate = (current_line + " " + word).strip()
            if current_line and pdfmetrics.stringWidth(candidate, self.font_name, self.font_size) > avail_width:
                self.lines.append(current_line)
                current_line = word
            else:
                current_line = candidate
        if current_line:
            self.lines.append(current_line)
        self.height = max(1, len(self.lines)) * self.leading
        return self.width, self.height

    def draw(self):
        self.canv.setFont(self.font_name, self.font_size)
        self.canv.setFillColor(self.color)
        baseline = self.height - self.leading + (self.leading - self.font_size) / 2
        for line in self.lines:
            self.canv.drawCentredString(self.width / 2, baseline, line)
            baseline -= self.leading


def generate_evaluator_report_pdf(submissions, status, track, specific_track):
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=12 * mm,
        leftMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title="Evaluator Submissions Report",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "EvaluatorReportTitle",
        parent=styles["Title"],
        fontSize=15,
        leading=18,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#0A2540"),
        spaceAfter=5,
    )
    criteria_style = ParagraphStyle(
        "EvaluatorReportCriteria",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#4B5563"),
    )
    cell_style = ParagraphStyle(
        "EvaluatorReportCell",
        parent=styles["Normal"],
        fontSize=7.5,
        leading=9,
    )
    header_style = ParagraphStyle(
        "EvaluatorReportHeader",
        parent=cell_style,
        textColor=colors.white,
        fontName="Helvetica-Bold",
    )
    criteria = " | ".join((
        "Status: " + ("All submissions" if status == "all" else status.title()),
        "Track: " + (track or "All tracks"),
        "Sub-track: " + (specific_track or "All sub-tracks"),
    ))
    story = [
        Paragraph("Evaluator Submissions Report", title_style),
        Paragraph(escape(criteria), criteria_style),
        Spacer(1, 6 * mm),
    ]

    rows = [[
        _cell(label, header_style)
        for label in ("No.", "Research title", "Author(s)", "University / Agency", "Track", "Sub-track", "Status", "Date")
    ]]
    group_commands = []
    number = 1
    ordered_submissions = sorted(
        submissions,
        key=lambda submission: (
            _natural_sort_key(submission.selected_track),
            _natural_sort_key(submission.specific_track),
        ),
    )
    for _, group in groupby(
        ordered_submissions,
        key=lambda submission: (
            _normalized_group_value(submission.selected_track),
            _normalized_group_value(submission.specific_track),
        ),
    ):
        group_submissions = list(group)
        track_name = _display_group_value(group_submissions[0].selected_track, "Unassigned track")
        sub_track_name = _display_group_value(group_submissions[0].specific_track, "Unassigned sub-track")
        group_row = len(rows)
        group_label = (
            f"Track: {track_name}"
            f"    Sub-track: {sub_track_name}"
            f"    ({len(group_submissions)} submission"
            f"{'' if len(group_submissions) == 1 else 's'})"
        )
        rows.append([CenteredGroupHeading(group_label)] + [""] * 7)
        group_commands.extend([
            ("SPAN", (0, group_row), (-1, group_row)),
            ("BACKGROUND", (0, group_row), (-1, group_row), colors.HexColor("#E8F5E8")),
            ("NOSPLIT", (0, group_row), (-1, group_row + 1)),
        ])

        for submission in group_submissions:
            created_at = submission.created_at
            submission_date = created_at.strftime("%Y-%m-%d") if isinstance(created_at, datetime) else created_at or "—"
            rows.append([
                _cell(number, cell_style),
                _cell(submission.research_title, cell_style),
                _cell(submission.author, cell_style),
                _cell(submission.university_agency, cell_style),
                _cell(track_name, cell_style),
                _cell(sub_track_name, cell_style),
                _cell(submission.status.title(), cell_style),
                _cell(submission_date, cell_style),
            ])
            number += 1

    table = Table(
        rows,
        colWidths=[9 * mm, 63 * mm, 34 * mm, 43 * mm, 38 * mm, 42 * mm, 18 * mm, 22 * mm],
        repeatRows=1,
        hAlign="LEFT",
    )
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0A2540")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F4F7FB")]),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D4D9E1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        *group_commands,
    ]))
    story.append(table)
    document.build(story)
    buffer.seek(0)
    return buffer
