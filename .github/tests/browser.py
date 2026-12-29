"""Run against a local HTTP server. Never submit a real form."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=["--no-sandbox"])
    p = browser.new_page(reduced_motion="reduce")
    p.set_default_timeout(4500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def intercept(r):
        if r.request.url.startswith("http://127.0.0.1:"): return r.continue_()
        if "challenges.cloudflare.com/" in r.request.url:
            return r.fulfill(content_type="text/javascript",body="window.turnstile={ready:f=>f(),render:(id,o)=>{o.callback('mock');return 1},reset:()=>{}}")
        if "contact-api." in r.request.url:
            return r.fulfill(json={"ok":True},headers={"Access-Control-Allow-Origin":"*"})
        r.abort()
    p.route("**/*",intercept)
    for w in [390,1440,320,768]:
        p.set_viewport_size({"width":w,"height":860})
        for path in ["","projects.html","contact.html","experience.html","about.html","services.html","shadow-ai-assessment/","assets/pdfs/privacy-policy.html","assets/pdfs/terms-of-service.html","404.html"]:
            p.goto("http://127.0.0.1:8100/"+path)
            if p.evaluate("document.documentElement.scrollWidth>innerWidth+1"): errors.append((w,path,"overflow"))
            if w==390:
                if path=="":
                    p.click(".burger")
                    p.click(".m-toggle")
                    assert p.locator(".m-panel").first.evaluate("el=>!el.inert")
                    p.keyboard.press("Escape")
                    p.keyboard.press("Control+k")
                    p.wait_for_selector(".cmdk.open")
                    p.keyboard.press("Escape")
                if path=="projects.html": assert p.locator(".project-card").count()==15
                if path=="contact.html":
                    p.click(".submit-btn")
                    assert p.locator("#name").get_attribute("aria-invalid")=="true"
                    for key,value in dict(name="Test User",email="test@example.org",subject="Website testing",message="Test form validation in an isolated local browser session.").items(): p.fill("#"+key,value)
                    p.click(".submit-btn")
                    p.wait_for_selector("#formMessage.success")
                if path=="experience.html":
                    p.locator(".tl-more").first.click()
                    assert p.locator(".tl-more").first.get_attribute("aria-expanded")=="true"
                if path=="shadow-ai-assessment/": assert p.locator(".question").count()==12
        print("tested",w,errors,flush=True)
    p.on("console",lambda msg: print(msg.text) if msg.type=="warning" else None)
    p.emulate_media(reduced_motion="no-preference")
    p.set_viewport_size({"width":1440,"height":900})
    p.goto("http://127.0.0.1:8100/")
    p.evaluate("document.querySelector('.code-body').scrollIntoView({block: 'center', behavior: 'instant'})")
    p.wait_for_function("document.querySelector('.code-body').textContent.length>5", timeout=15000)
    p.evaluate("document.querySelector('.hero-stats').scrollIntoView({block: 'center', behavior: 'instant'})")
    print("Counters",p.locator("[data-count]").all_text_contents(),errors,flush=True)
    p.wait_for_function("[...document.querySelectorAll('[data-count]')].every(el=>el.textContent===el.dataset.count)",timeout=15000)
    assert not errors,errors
    browser.close()
