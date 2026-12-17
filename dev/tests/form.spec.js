// The form itself, in every browser. Third-party scripts are blocked here, which also proves the form works without them.
const { test, expect } = require("@playwright/test");
const { setup, toContact, fillContact, submitBtn, events, form, HOST } = require("./harness");
const ADS = "?utm_source=facebook&utm_medium=paid_social&utm_campaign=Bath%20%26%20Shower&utm_content=ad1&utm_term=set1&campaign_id=111&adset_id=222&ad_id=333&fbclid=abc";
const TY = /\/thank-you\/index\.html/;
const names = async p => (await events(p)).map(e => e.event);
// remembers events across the jump to the thank-you page
const recordLanding = page => page.addInitScript(() => { addEventListener("pagehide", () => { try { if (document.body.dataset.page === "landing") localStorage.setItem("ev", JSON.stringify([...(window.dataLayer || []), ...(window.rbsTestLog || [])].filter(e => e && typeof e.event === "string" && !e.event.startsWith("gtm.")))); } catch (e) {} }); });
const landing = page => page.evaluate(() => JSON.parse(localStorage.getItem("ev") || "[]"));

for (const n of [0, 1]) test(`lead from the ${n ? "bottom" : "top"} form is sent once with every field`, async ({ page, context }) => {
  const { log } = await setup(context); await recordLanding(page);
  await page.goto(HOST + "/" + ADS);
  const f = await toContact(page, n); await fillContact(f);
  const button = (await submitBtn(f).textContent()).trim();
  await submitBtn(f).click(); await page.waitForURL(TY);
  expect(log.zapier).toHaveLength(1);
  const z = log.zapier[0];
  expect(z).toMatchObject({ first_name: "Testfirst", last_name: "Testlast", email: "qa@example.com", phone: "2315550101", zip: "49684", office: "Traverse City",
    is_test: "no", brand: "Bath", lead_source: "Meta Landing Page - Bath", utm_source: "facebook", utm_medium: "paid_social", utm_campaign: "Bath & Shower",
    utm_content: "ad1", utm_term: "set1", campaign_id: "111", adset_id: "222", ad_id: "333", fbclid: "abc" });
  for (const k of ["project", "for_whom", "homeowner", "timeline", "event_id", "page_url", "consent_text", "submitted_at"]) expect(z[k], k).toBeTruthy();
  expect(z.consent_text).toContain(`By tapping ${button}, you agree`);
  await expect(page.locator("h1")).toHaveText("You're All Set, Testfirst.");
  const ty = (await events(page)).filter(e => e.event === "generate_lead");
  expect(ty).toHaveLength(1); expect(ty[0].event_id).toBe(z.event_id);
  const ev = await landing(page);
  expect(ev.map(e => e.event + (e.event === "form_step_completed" ? ":" + e.step_name : ""))).toEqual(["quote_form_start", "zip_completed", "start_quote",
    "form_step_completed:project", "form_step_completed:for_whom", "form_step_completed:homeowner", "form_step_completed:timeline",
    "form_submit_attempt", "form_step_completed:contact", "form_submit_sent"]);
  expect(ev.filter(e => e.form_location).every(e => e.form_location === (n ? "bottom" : "top"))).toBe(true);
  // no contact details, zip or answers in any event
  expect(JSON.stringify(ev)).not.toMatch(/testfirst|testlast|qa@|555|49684|walk-in|spouse|parent|owned|soon/i);
  await page.reload(); expect(await names(page)).not.toContain("generate_lead");
});

test("thank-you page opened directly does not count as a lead", async ({ page, context }) => {
  await setup(context); await page.goto(HOST + "/thank-you/index.html");
  expect(await names(page)).not.toContain("generate_lead");
});

test("test mode sends no tracking, sticks through the form and thank-you page, and can be exited", async ({ page, context }) => {
  const { log } = await setup(context); const tried = [];
  page.on("request", r => { if (/googletagmanager|facebook|google-analytics/.test(new URL(r.url()).hostname)) tried.push(r.url()); });
  await page.goto(HOST + "/?test=1&utm_source=facebook"); await expect(page.locator("[data-test-banner]")).toBeVisible();
  await page.goto(HOST + "/"); await expect(page.locator("[data-test-banner]")).toBeVisible(); // no ?test=1 this time
  const f = await toContact(page); await fillContact(f); await submitBtn(f).click(); await page.waitForURL(TY);
  await expect(page.locator("[data-test-banner]")).toBeVisible();
  expect(log.zapier).toHaveLength(1); expect(log.zapier[0].is_test).toBe("yes");
  expect(tried).toEqual([]); expect(await page.evaluate(() => dataLayer.length)).toBe(0);
  await page.goto(HOST + "/"); await page.locator("[data-test-banner] a").click(); await page.waitForURL(/test=0/, { waitUntil: "load" });
  await expect(page.locator("[data-test-banner]")).toHaveCount(0);
  await page.goto(HOST + "/"); await expect(page.locator("[data-test-banner]")).toHaveCount(0);
  const g = await toContact(page); await fillContact(g); await submitBtn(g).click(); await page.waitForURL(TY);
  expect(log.zapier[1].is_test).toBe("no"); expect(log.zapier[1].utm_source).toBeUndefined();
});

test("invalid entries send nothing and show a clear message", async ({ page, context }) => {
  const { log } = await setup(context); await page.goto(HOST + "/");
  const z = form(page); await z.locator("[name=zip]").fill("123"); await z.locator(".btn").click(); await expect(z.locator(".err")).toContainText("5-digit");
  await z.locator("[name=zip]").fill("90210"); await z.locator(".btn").click(); await expect(z.locator(".oos")).toContainText("outside our service area");
  const f = await toContact(page);
  await submitBtn(f).click(); await expect(f.locator(".err")).toContainText("first and last name");
  await fillContact(f, { first: "A", last: "B", email: "bad", phone: "231" }); await submitBtn(f).click(); await expect(f.locator(".err")).toContainText("valid email");
  await f.locator("[name=email]").fill("a@b.co"); await submitBtn(f).click(); await expect(f.locator(".err")).toContainText("10-digit");
  const bad = (await events(page)).filter(e => e.event === "form_validation_error").map(e => e.error_field + ":" + e.error_type);
  expect(bad).toEqual(["zip:format", "zip:out_of_area", "first_name:missing", "email:format", "phone:format"]);
  expect(log.zapier).toHaveLength(0); expect(page.url()).not.toMatch(TY);
});

test("autofilled hidden field never loses the lead", async ({ page, context }) => {
  const { log } = await setup(context); await page.goto(HOST + "/");
  const f = await toContact(page); await fillContact(f); await f.locator("[name=rbs_hp_x9]").evaluate(e => e.value = "Acme");
  await submitBtn(f).click(); await expect(f.locator(".err")).toHaveText("Please tap the button once more."); expect(log.zapier).toHaveLength(0);
  await submitBtn(f).click(); await page.waitForURL(TY); expect(log.zapier).toHaveLength(1);
});

test("failed send keeps the answers, shows an error, counts no lead, and can be retried", async ({ page, context }) => {
  const { log, state } = await setup(context, { zapier: "fail" }); await page.goto(HOST + "/");
  const f = await toContact(page); await fillContact(f); await submitBtn(f).click();
  await expect(f.locator(".err")).toContainText("couldn't send"); await expect(f.locator("[name=email]")).toHaveValue("qa@example.com");
  expect(await names(page)).toContain("form_submit_failure");
  expect(await page.evaluate(() => sessionStorage.getItem("rbs_event_id"))).toBeNull();
  await page.waitForTimeout(4500); expect(page.url()).not.toMatch(TY);
  state.zapier = "ok"; await submitBtn(f).click(); await page.waitForURL(TY); expect(log.zapier).toHaveLength(2);
});

test("no answer from the server: moves on after 4 seconds and sends once", async ({ page, context }) => {
  const { log } = await setup(context, { zapier: "hang" }); await recordLanding(page); await page.goto(HOST + "/");
  const f = await toContact(page); await fillContact(f); await submitBtn(f).click(); await page.waitForURL(TY, { timeout: 9000 });
  expect(log.zapier).toHaveLength(1); expect((await landing(page)).find(e => e.event === "form_submit_sent").submit_result).toBe("timeout");
});

test("double-click and Enter send one lead", async ({ page, context }) => {
  const { log } = await setup(context); await page.goto(HOST + "/");
  let f = await toContact(page); await fillContact(f); await submitBtn(f).dblclick({ force: true }).catch(() => {}); await page.waitForURL(TY); expect(log.zapier).toHaveLength(1);
  await page.goto(HOST + "/"); f = await toContact(page); await fillContact(f); await f.locator("[name=phone]").press("Enter"); await page.waitForURL(TY); expect(log.zapier).toHaveLength(2);
});

test("Back keeps answers", async ({ page, context }) => {
  await setup(context); await page.goto(HOST + "/"); const f = await toContact(page); await fillContact(f);
  await f.locator(".back").click(); await expect(f.locator(".choice.on")).toHaveCount(1); await f.locator(".choice").nth(1).click(); await expect(f.locator("[name=first_name]")).toBeVisible();
});

test("every field has a visible label, the right autofill hints and no duplicate ids; no sideways scroll", async ({ page, context }, info) => {
  await setup(context); await page.goto(HOST + "/");
  await expect(form(page).getByLabel("Enter the Zip Code of the Home")).toHaveAttribute("autocomplete", "postal-code");
  await toContact(page, 0); const f = await toContact(page, 1);
  for (const [label, name, ac, type] of [["First name", "first_name", "given-name", "text"], ["Last name", "last_name", "family-name", "text"], ["Email address", "email", "email", "email"], ["Phone number", "phone", "tel", "tel"]]) {
    for (const n of [0, 1]) { const i = form(page, n).getByLabel(label, { exact: true });
      await expect(i).toHaveAttribute("name", name); await expect(i).toHaveAttribute("autocomplete", ac); await expect(i).toHaveAttribute("type", type); }
    const l = f.locator("label", { hasText: label }); await expect(l).toBeVisible();
    await f.locator(`[name=${name}]`).fill(type === "email" ? "a@b.co" : "5"); await expect(l).toBeVisible();
  }
  expect(await page.evaluate(() => { const a = [...document.querySelectorAll("[id]")].map(e => e.id); return a.length - new Set(a).size; })).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await form(page, 0).scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/${info.project.name}-contact.png` });
});

test("works when the browser blocks storage", async ({ page, context }) => {
  const { log } = await setup(context);
  await page.addInitScript(() => Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } }));
  await page.goto(HOST + "/?test=1"); let f = await toContact(page); await fillContact(f); await submitBtn(f).click(); await page.waitForURL(/thank-you\/index\.html\?test=1/);
  await expect(page.locator("[data-test-banner]")).toBeVisible(); expect(log.zapier[0].is_test).toBe("yes");
  await page.goto(HOST + "/"); f = await toContact(page); await fillContact(f); await submitBtn(f).click(); await page.waitForURL(TY); expect(log.zapier[1].is_test).toBe("no");
});

test("changing the button text in config.js changes the consent line too", async ({ page, context }) => {
  const { log } = await setup(context, { config: { SUBMIT_LABEL: "Request My Design Consultation" } }); await page.goto(HOST + "/");
  const f = await toContact(page); await expect(submitBtn(f)).toHaveText("Request My Design Consultation");
  await expect(f.locator(".fine")).toContainText("By tapping Request My Design Consultation, you agree that Rainbow Bath & Shower may call or text you");
  await fillContact(f); await submitBtn(f).click(); await page.waitForURL(TY); expect(log.zapier[0].consent_text).toContain("Request My Design Consultation");
});
