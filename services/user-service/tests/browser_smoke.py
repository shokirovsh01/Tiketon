"""Optional real-browser smoke test; run against a disposable local User Service."""

import argparse
from uuid import uuid4

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8001")
    parser.add_argument("--chromium", help="Optional path to a Chromium executable")
    parser.add_argument(
        "--no-sandbox", action="store_true", help="Only for isolated test environments"
    )
    args = parser.parse_args()
    base = args.url.rstrip("/")
    email = f"browser-{uuid4().hex}@example.com"
    password = "browser-password-123"

    with sync_playwright() as p:
        launch_options = {}
        if args.chromium:
            launch_options["executable_path"] = args.chromium
        if args.no_sandbox:
            launch_options["args"] = [
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--single-process",
                "--no-zygote",
            ]
        browser = p.chromium.launch(**launch_options)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/")
        assert page.url.endswith("/login/")
        page.locator("#register").click()
        page.locator("[name=email]").fill(email)
        page.locator("[name=first_name]").fill("Test User")
        page.locator("[name=password]").fill(password)
        page.locator("[name=confirm]").fill("not-matching-password")
        page.locator("button[type=submit]").click()
        page.wait_for_selector("#status.error")
        assert "не совпадают" in page.locator("#status").inner_text()
        page.locator("[name=confirm]").fill(password)
        page.locator("button[type=submit]").click()
        page.wait_for_url("**/profile/")
        page.locator("#form").wait_for(state="visible")
        assert page.locator("[name=email]").input_value() == email
        assert page.locator("[name=first_name]").input_value() == "Test User"
        page.locator("[name=phone]").fill("+992000000000")
        page.locator("button[type=submit]").click()
        page.wait_for_function(
            "document.querySelector('#status').textContent.includes('сохранены')"
        )
        page.reload()
        page.wait_for_function(
            "document.querySelector('[name=phone]').value === '+992000000000'"
        )
        assert page.evaluate("sessionStorage.getItem('access_token')") is not None
        assert page.evaluate("sessionStorage.getItem('refresh_token')") is None
        assert page.evaluate(r"""() => {
          return Ticketon.safeNext('/wallet/?event_id=10') === '/wallet/?event_id=10' &&
            ['//evil.example', 'https://evil.example/', '/\\evil.example',
             '/wallet/?event_id=bad', '/wallet/?event_id=1&event_id=2',
             '/profile/#bad'].every(s => Ticketon.safeNext(s)==='/profile/');
        }""")
        # Check desktop and mobile layouts, including narrow phones.
        for width in (320, 375, 768, 1280):
            page.set_viewport_size({"width": width, "height": 812})
            assert page.evaluate(
                "document.documentElement.scrollWidth <= window.innerWidth"
            )
        page.set_viewport_size({"width": 375, "height": 812})
        page.locator("#logout").click()
        page.wait_for_url("**/login/")
        assert page.evaluate("sessionStorage.getItem('access_token')") is None
        page.goto(base + "/profile/")
        page.wait_for_url("**/login/?next=%2Fprofile%2F")
        page.locator("[name=email]").fill(email)
        page.locator("[name=password]").fill("wrongpassword")
        page.locator("button[type=submit]").click()
        page.wait_for_selector("#status.error")
        page.locator("[name=password]").fill(password)
        page.locator("button[type=submit]").click()
        page.wait_for_url("**/profile/")
        page.locator("#form").wait_for(state="visible")
        assert page.locator("[name=phone]").input_value() == "+992000000000"

        def expired_on_save(route):
            if route.request.method == "PUT":
                route.fulfill(
                    status=401,
                    content_type="application/json",
                    body='{"error":{"message":"Expired"}}',
                )
            else:
                route.continue_()

        page.route("**/users/*", expired_on_save)
        page.locator("button[type=submit]").click()
        page.wait_for_url("**/login/?next=%2Fprofile%2F")
        assert page.evaluate("sessionStorage.getItem('access_token')") is None
        assert not errors, errors
        browser.close()
    print(
        "Browser smoke: registration, login, profile update, logout, redirects, mobile layout PASS"
    )


if __name__ == "__main__":
    main()
