from datetime import datetime, timezone



def calendar_file(event):
    def escape(value):
        return str(value).replace("\\", "\\\\").replace("\r", "").replace("\n", "\\n").replace(",", "\\,").replace(";", "\\;")
    def stamp(dt):
        return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ticketon//Events//EN",
        "BEGIN:VEVENT", f"UID:ticketon-{event['id']}@ticketon.local",
        "DTSTAMP:"+stamp(datetime.now(timezone.utc)),
        "DTSTART:"+stamp(datetime.fromisoformat(event["date_time"])),
        "SUMMARY:"+escape(event.get("title","Ticketon")),
        "LOCATION:"+escape(event.get("venue_name","")),
        "END:VEVENT", "END:VCALENDAR",
    ]
    out = []
    for line in lines:
        part = ""
        for char in line:
            if len((part+char).encode()) > 75:
                out.append(part)
                part = " "
            part += char
        out.append(part)
    return ("\r\n".join(out)+"\r\n").encode()
