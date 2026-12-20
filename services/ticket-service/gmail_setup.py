"""Run locally with the same Windows user as Ticket Service. Never served over HTTP."""
import argparse
import re
import smtplib
import ssl
import threading
import tkinter as tk
import webbrowser
from email.message import EmailMessage
from queue import Empty, Queue
from types import SimpleNamespace

from app.document import ticket_pdf
from app.gmail import HOST, PORT, account_name, save_app_password


def verify(email, password):
    sample = SimpleNamespace(id=0, event_title="Проверка почты Ticketon", price=0,
                             currency="TJS", seat="1-1")
    pdf = ticket_pdf(sample, "TICKETON-DEMO-NOT-VALID", "ru", "Тестовый QR · не действует для входа")
    msg = EmailMessage()
    msg["From"] = f"Ticketon <{email}>"
    msg["To"] = email
    msg["Subject"] = "Ticketon · проверка доставки PDF"
    msg.set_content("Это проверка отправки через Gmail. Во вложении образец билета. Покупка не оформлялась.")
    msg.add_attachment(pdf, maintype="application", subtype="pdf", filename="ticketon-test.pdf")
    with smtplib.SMTP_SSL(HOST, PORT, timeout=15, context=ssl.create_default_context()) as smtp:
        smtp.login(email, password)
        smtp.send_message(msg)
    save_app_password(email, password)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("email", type=account_name)
    email = parser.parse_args().email
    root = tk.Tk()
    root.title("Ticketon · Настройка почты на этом компьютере")
    root.configure(bg="#f5f7ff", padx=26, pady=20)
    root.resizable(False, False)
    def label(text, size=11, color="#172044", bold=False):
        widget = tk.Label(root, text=text, fg=color, bg="#f5f7ff", justify="left",
                          wraplength=490, font=("Segoe UI", size, "bold" if bold else "normal"))
        widget.pack(anchor="w", pady=4)
        return widget
    label("ticketon  /  SMTP", 17, "#304ffe", True)
    label(email, 13, bold=True)
    label("Нужен отдельный 16-значный пароль приложения Google для Ticketon. Обычный пароль от почты сюда не вводите.")
    link = label("Создать пароль приложения в Google ↗", 11, "#304ffe")
    link.configure(cursor="hand2")
    link.bind("<Button-1>", lambda _: webbrowser.open("https://myaccount.google.com/apppasswords"))
    field = tk.Entry(root, show="•", exportselection=False, font=("Segoe UI", 16), width=34)
    field.pack(fill="x", pady=9, ipady=5)
    label("Проверка отправит один образец PDF на ваш адрес. После успеха ключ сохранится в диспетчере учётных данных Windows для отправки билетов покупателям.", 10)
    status = label("", 10, "#243470")
    queue = Queue()

    def worker(secret):
        try:
            verify(email, secret)
        except smtplib.SMTPAuthenticationError:
            queue.put((False, "Google отклонил вход. Проверьте адрес и пароль приложения."))
        except (smtplib.SMTPException, TimeoutError, ConnectionError, ssl.SSLError):
            queue.put((False, "Gmail не подтвердил отправку. Проверьте подключение и повторите."))
        except Exception:
            queue.put((False, "Не удалось завершить настройку. Проверьте доступ к Gmail и хранилищу Windows."))
        else:
            queue.put((True, "Gmail принял тестовое письмо. Проверьте почту. Можно закрыть это окно."))

    def poll():
        try:
            ok, text = queue.get_nowait()
        except Empty:
            root.after(250, poll)
            return
        status.configure(text=text, fg="#137045" if ok else "#a5364a")
        root.protocol("WM_DELETE_WINDOW", root.destroy)
        if ok:
            button.configure(text="Готово", command=root.destroy, state="normal")
        else:
            button.configure(state="normal")
            field.configure(state="normal")
            field.focus_set()

    def submit():
        if str(field.cget("state")) == "disabled":
            return
        secret = "".join(field.get().split())
        field.delete(0, "end")
        if not re.fullmatch("[a-zA-Z0-9]{16}", secret):
            status.configure(text="Введите 16 символов пароля приложения Google.")
            return
        field.configure(state="disabled")
        button.configure(state="disabled")
        status.configure(text="Проверяем соединение с Gmail…")
        root.protocol("WM_DELETE_WINDOW", lambda: None)
        threading.Thread(target=worker, args=(secret,), daemon=True).start()
        root.after(240, poll)

    button = tk.Button(root, text="Подключить и отправить тест себе", command=submit,
                       bg="#304ffe", fg="white", font=("Segoe UI", 11, "bold"), relief="flat")
    button.pack(fill="x", ipady=9, pady=5)
    field.bind("<Return>", lambda _: submit())
    field.focus_set()
    root.lift()
    root.mainloop()


if __name__ == "__main__":
    main()
