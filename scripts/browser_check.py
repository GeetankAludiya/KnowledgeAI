"""Run against local services. Uses an isolated, disposable browser profile."""

import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
images = ROOT / "docs/images"
images.mkdir(exist_ok=True)
url = os.environ.get("WEB_URL", "http://127.0.0.1:5173")
with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"), headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
    page.set_default_timeout(120000)
    expect.set_options(timeout=120000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: print(e.type, e.text[:220], flush=True) if e.type == "error" else None)
    page.on("response", lambda r: print(r.status, r.url, flush=True) if r.status >= 400 else None)

    def button(text):
        return page.get_by_role("button", name=text, exact=True)

    def nav(text):
        page.locator(".nav").get_by_text(text, exact=True).click()

    def snap(name):
        page.wait_for_timeout(600)
        page.screenshot(path=images / (name + ".png"))
        print(name, page.title(), flush=True)

    try:
        page.goto(url)
        expect(page.get_by_text("Workspace overview")).to_be_visible(timeout=30000)
        snap("welcome")
        button("New knowledge base").first.click()
        page.get_by_placeholder("e.g. Operations handbook").fill("Northstar Works")
        page.locator("form").get_by_text("Create knowledge base").click()
        page.locator("input[type=file]").set_input_files(str(ROOT / "data/sample/People handbook.txt"))
        expect(page.locator("tbody tr")).to_have_count(1)
        button("Import sample library").click()
        expect(page.locator("tbody tr")).to_have_count(12)
        expect(page.locator(".progress")).to_have_count(0)
        page.locator("button[title='Inspect chunks']").first.click()
        expect(page.locator(".chunk")).to_have_count(1)
        button("Close").click()
        page.wait_for_timeout(6500)
        snap("library")
        nav("Retrieval")
        q = "How many days of annual leave do employees receive?"
        page.get_by_placeholder("Search the selected knowledge base").fill(q)
        page.get_by_label("Retrieval mode").select_option("hybrid")
        button("Search").click()
        expect(page.locator(".hit").first).to_contain_text("People handbook.txt")
        snap("retrieval")
        nav("AI chat")
        page.get_by_label("Message", exact=True).fill(q)
        button("Send message").click()
        expect(page.locator(".citation").first).to_be_visible()
        expect(page.locator(".prose")).to_contain_text("24")
        page.locator(".citation").first.click()
        expect(page.locator("[role=dialog] pre")).to_contain_text("24 paid days")
        button("Close").click()
        snap("chat")
        page.reload()
        nav("AI chat")
        page.locator(".thread button").first.click()
        expect(page.locator(".prose")).to_contain_text("24")
        nav("Agent workflow")
        expect(page.locator(".node").first).to_be_visible()
        snap("workflow")
        nav("Settings")
        page.get_by_label("Top-K").fill("5")
        button("Save changes").click()
        expect(page.get_by_text("Settings saved")).to_be_visible()
        page.get_by_label("Top-K").fill("4")
        button("Save changes").click()
        page.wait_for_timeout(950)
        nav("Evaluations")
        button("Run evaluation").click()
        expect(button("Export JSON")).to_be_visible(timeout=360000)
        page.wait_for_timeout(6800)
        snap("evaluation")
        nav("Overview")
        snap("dashboard")
        button("Switch theme").click()
        snap("dark")
        button("Switch theme").click()
        page.set_viewport_size({"width": 390, "height": 844})
        snap("mobile")
        assert page.evaluate("document.body.scrollWidth<=innerWidth"), "Horizontal overflow"
        assert not errors, errors
        print(
            "PASS: real browser, file, search, answer, citation, history, evaluation and mobile",
            flush=True,
        )
    except Exception:
        page.screenshot(path=ROOT / "logs/browser-failure.png")
        print(page.locator("body").inner_text()[:1300], errors, flush=True)
        raise
    finally:
        browser.close()
