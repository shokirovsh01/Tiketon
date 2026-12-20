"""Real Chromium smoke test against a disposable, running User Service.

Other services' landing documents are intercepted to test the cross-page
handoff under one origin without requiring the team proxy or selling tickets.
All User Service requests use the real backend.
"""

import argparse
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

WALLET = "/wallet/?event_id=1"
EVENTS = "/events/"
PROFILE = "/profile/"


def auth_url(base, path, next_path=None):
    return base + path + ("?" + urlencode({"next": next_path}) if next_path else "")


def assert_layout(page):
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    expect(page.locator("#form")).to_be_visible()
    expect(page.locator("button[type=submit]")).to_be_visible()
    assert page.evaluate("""() => {
        const bounds = document.querySelector('#form').getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= window.innerWidth;
    }""")


def assert_next_link(page, selector, path, expected):
    href = urlsplit(page.locator(selector).get_attribute("href"))
    assert href.path == path
    assert parse_qs(href.query) == {"next": [expected]}


def assert_safe_next(page):
    assert page.evaluate(r"""() => {
        const allowed = ['/events/', '/wallet/', '/wallet/?event_id=1', '/profile/'];
        const denied = [null, '', 'https://evil.example/', '//evil.example',
            '/\\evil.example', '/wallet/?event_id=bad', '/wallet/?event_id=0',
            '/wallet/?event_id=-1', '/wallet/?event_id=1&event_id=2',
            '/wallet/?event_id=1&extra=2', '/profile/#bad', '/events/?extra=1',
            '/login/', '/register/'];
        return allowed.every(s => Ticketon.safeNext(s) === s) &&
            denied.every(s => Ticketon.safeNext(s) === '/events/');
    }""")


def submit_and_check_token(page, base, destination, email):
    # Forward the login request unchanged to the real backend and capture its
    # response before navigation clears Chromium's network response cache.
    responses = []

    def capture_login(route):
        if route.request.method != "POST":
            route.continue_()
            return
        result = route.fetch(max_redirects=0)
        responses.append((result.status, result.json()))
        route.fulfill(response=result)

    page.route(base + "/login", capture_login)
    try:
        page.locator("button[type=submit]").click()
        page.wait_for_url(base + destination)
    finally:
        page.unroute(base + "/login", capture_login)
    assert len(responses) == 1 and responses[0][0] == 200
    pair = responses[0][1]
    assert pair["refresh_token"] and pair["access_token"]
    # The destination is a new same-origin document, so it can read the token.
    storage = page.evaluate("Object.fromEntries(Object.entries(sessionStorage))")
    assert storage == {"access_token": pair["access_token"]}
    assert page.evaluate("localStorage.length") == 0
    assert page.context.cookies() == []
    assert pair["access_token"] not in page.url
    assert pair["refresh_token"] not in page.url
    # Verify the handed-off token against the actual User Service, not a mock.
    current = page.evaluate("""async () => {
        const response = await fetch('/users/me', {
            headers: {Authorization: 'Bearer ' + sessionStorage.getItem('access_token')}
        });
        return {status: response.status, user: await response.json()};
    }""")
    assert current["status"] == 200 and current["user"]["email"] == email


def check_viewport(browser, base, width, screenshots_dir=None):
    email = f"browser-{uuid4().hex}@example.com"
    password = "browser-password-123"
    context = browser.new_context(viewport={"width": width, "height": 900})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def screenshot(name):
        if screenshots_dir:
            page.screenshot(
                path=str(screenshots_dir / f"{name}-{width}.png"), full_page=True
            )

    # Simulate the two other services' destination documents at the shared origin.
    # No User Service API or form processing is mocked.
    def destination_stub(route):
        path = urlsplit(route.request.url).path
        route.fulfill(
            status=200,
            content_type="text/html; charset=utf-8",
            body=f"<!doctype html><html><body><main>Test destination: {path}</main></body></html>",
        )

    context.route(base + "/wallet/**", destination_stub)
    context.route(base + "/events/**", destination_stub)

    # Checkout visitor follows login -> registration; both links preserve next.
    page.goto(auth_url(base, "/login/", WALLET))
    assert_layout(page)
    screenshot("login")
    assert_safe_next(page)
    assert_next_link(page, "#register", "/register/", WALLET)
    page.locator("#register").click()
    page.wait_for_url(auth_url(base, "/register/", WALLET))
    assert_layout(page)
    screenshot("register")
    assert_next_link(page, "#login", "/login/", WALLET)
    page.locator("[name=email]").fill(email)
    page.locator("[name=first_name]").fill("Test User")
    page.locator("[name=password]").fill(password)
    page.locator("[name=confirm]").fill("not-matching-password")
    page.locator("button[type=submit]").click()
    expect(page.locator("#status")).to_contain_text("Пароли не совпадают")
    page.locator("[name=confirm]").fill(password)
    submit_and_check_token(page, base, WALLET, email)
    print(f"{width}px registration -> {WALLET}: PASS")

    # Existing user signs in from checkout and returns to the same event.
    page.evaluate("sessionStorage.clear()")
    page.goto(auth_url(base, "/login/", WALLET))
    assert_layout(page)
    page.locator("[name=email]").fill(email)
    page.locator("[name=password]").fill(password)
    submit_and_check_token(page, base, WALLET, email)
    print(f"{width}px login -> {WALLET}: PASS")

    # Regular login must go to the event listing, not the local profile.
    page.evaluate("sessionStorage.clear()")
    page.goto(auth_url(base, "/login/"))
    assert_layout(page)
    assert_next_link(page, "#register", "/register/", EVENTS)
    page.locator("[name=email]").fill(email)
    page.locator("[name=password]").fill("wrong-password")
    page.locator("button[type=submit]").click()
    expect(page.locator("#status")).to_have_class("status error")
    assert page.evaluate("sessionStorage.length") == 0
    page.locator("[name=password]").fill(password)
    submit_and_check_token(page, base, EVENTS, email)

    # An invalid next is also downgraded to the safe default during real login.
    page.evaluate("sessionStorage.clear()")
    page.goto(auth_url(base, "/login/", "//evil.example/"))
    page.locator("[name=email]").fill(email)
    page.locator("[name=password]").fill(password)
    submit_and_check_token(page, base, EVENTS, email)
    print(f"{width}px regular login and unsafe next -> {EVENTS}: PASS")

    # Preserve the original profile-editing and logout regression checks.
    page.goto(base + PROFILE)
    expect(page.locator("#form")).to_be_visible()
    assert_layout(page)
    assert page.locator("[name=email]").input_value() == email
    assert page.locator("[name=first_name]").input_value() == "Test User"
    screenshot("profile")
    page.locator("[name=phone]").fill("+992000000000")
    page.locator("button[type=submit]").click()
    expect(page.locator("#status")).to_have_text("Данные сохранены")
    page.reload()
    expect(page.locator("[name=phone]")).to_have_value("+992000000000")
    page.locator("#logout").click()
    page.wait_for_url(base + "/login/")
    assert page.evaluate("sessionStorage.getItem('access_token')") is None
    page.goto(base + PROFILE)
    page.wait_for_url(auth_url(base, "/login/", PROFILE))
    page.locator("[name=email]").fill(email)
    page.locator("[name=password]").fill(password)
    submit_and_check_token(page, base, PROFILE, email)
    expect(page.locator("[name=phone]")).to_have_value("+992000000000")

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
    page.wait_for_url(auth_url(base, "/login/", PROFILE))
    assert page.evaluate("sessionStorage.length") == 0
    assert not errors, errors
    print(f"{width}px profile, logout, reauthentication, layout: PASS")
    context.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8001")
    parser.add_argument("--chromium", help="Optional path to a Chromium executable")
    parser.add_argument(
        "--screenshots-dir", type=Path, help="Optional folder for test screenshots"
    )
    parser.add_argument(
        "--no-sandbox", action="store_true", help="Only for isolated test environments"
    )
    args = parser.parse_args()
    base = args.url.rstrip("/")
    if args.screenshots_dir:
        args.screenshots_dir.mkdir(parents=True, exist_ok=True)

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
        # Separate browser processes keep the two test runs isolated, including
        # in restricted single-process Chromium environments.
        for width in (360, 1280):
            browser = p.chromium.launch(**launch_options)
            try:
                check_viewport(browser, base, width, args.screenshots_dir)
            finally:
                browser.close()
    print("Chromium smoke: 360px and desktop PASS")


if __name__ == "__main__":
    main()
