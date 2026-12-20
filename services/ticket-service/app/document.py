from io import BytesIO
from pathlib import Path
from threading import Lock

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode import createBarcodeDrawing
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

pdfmetrics.registerFont(TTFont("Ticketon", str(Path(__file__).with_name("DejaVuSans.ttf"))))
_lock = Lock()
labels = {
    "ru": ("Электронный билет", "Ряд", "Место", "Свободная посадка", "Покажите код при входе", "Учебный билет · не для реальной поездки"),
    "en": ("E-ticket", "Row", "Seat", "General admission", "Show this code at the entrance", "Training ticket · not valid for travel"),
    "tg": ("Чиптаи электронӣ", "Қатор", "Ҷой", "Ҷойи озод", "Рамзро ҳангоми воридшавӣ нишон диҳед", "Чиптаи омӯзишӣ · барои сафар эътибор надорад"),
}


def ticket_pdf(ticket, code, language="ru", info=""):
    with _lock:
        return _draw(ticket, code, labels.get(language, labels["ru"]), info)


def _draw(t, code, words, info):
    buf = BytesIO()
    doc = canvas.Canvas(buf, pagesize=(400, 600))
    doc.setTitle(f"Ticketon #{t.id}")

    def line(value, y, size, color="#111938"):
        doc.setFillColor(color)
        doc.setFont("Ticketon", size)
        doc.drawCentredString(200, y, value)

    doc.setFillColor("#111938")
    doc.rect(0, 0, 400, 600, fill=1, stroke=0)
    doc.setFillColor("#ffffff")
    doc.roundRect(16, 36, 368, 494, 20, fill=1, stroke=0)
    line("ticketon", 554, 27, "#d6ff59")
    line(f"{words[0]}  №{t.id}", 498, 13, "#304ffe")
    title = " ".join((t.event_title or f"Event #{t.event_id}").split())
    while pdfmetrics.stringWidth(title, "Ticketon", 17) > 320:
        title = title[:-2] + "…"
    line(title, 470, 17)
    while pdfmetrics.stringWidth(info, "Ticketon", 10) > 320:
        info = info[:-2] + "…"
    line(info, 448, 10)
    position = words[3]
    if t.seat:
        row, seat = t.seat.split("-")
        position = f"{words[1]} {row}   ·   {words[2]} {seat}"
    line(position, 423, 14)
    line(f"{t.price:.2f} {t.currency or 'TJS'}", 402, 15)
    doc.setDash(4, 4)
    doc.setStrokeColor("#bbc3dc")
    doc.line(32, 382, 368, 382)
    qr = createBarcodeDrawing("QR", value=code, width=260, height=260, barLevel="M")
    renderPDF.draw(qr, doc, 70, 108)
    line(words[4], 78, 13)
    line(words[5], 15, 10, "#ffffff")
    doc.save()
    return buf.getvalue()
