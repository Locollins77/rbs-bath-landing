// Runs the REAL published GTM container and the REAL WhatConverts script (Chromium only). All sends are intercepted.
const { test, expect } = require("@playwright/test");
const { setup, toContact, fillContact, submitBtn, HOST } = require("./harness");
test.skip(({ browserName }) => browserName !== "chromium", "needs Chromium's network-level block");
test.skip(({ channel }) => !!channel, "bundled Chromium run covers it");
test.skip(({ isMobile }) => isMobile, "desktop run covers it");
const wcLeads = log => log.wc.filter(x => /\/lead\/form/.test(x.url)).map(x => Object.fromEntries(new URLSearchParams(x.body)));

for (const n of [0, 1]) for (const how of ["click", "Enter"]) test(`real lead, ${n ? "bottom" : "top"} form, ${how}: one Meta Lead, one GA4 lead, one WhatConverts lead`, async ({ page, context }) => {
  const { log } = await setup(context, { realTrackers: true });
  await page.goto(HOST + "/?utm_source=facebook&utm_medium=paid_social&utm_campaign=x&ad_id=333"); await page.waitForTimeout(3500);
  const f = await toContact(page, n); await submitBtn(f).click(); await page.waitForTimeout(500);
  expect(wcLeads(log), "a blank try is not a lead").toHaveLength(0);
  await fillContact(f); await page.waitForTimeout(300);
  if (how === "Enter") await f.locator("[name=phone]").press("Enter"); else await submitBtn(f).click();
  await page.waitForURL(/thank-you/); await page.waitForTimeout(5000);
  expect(log.meta.map(x => x.ev).sort()).toEqual(["Lead", "PageView", "PageView", "StartQuote"]);
  expect(log.meta.every(x => x.text.includes("id=957697473160510"))).toBe(true);
  expect(log.meta.find(x => x.ev === "Lead").eid).toBe(log.zapier[0].event_id);
  expect(log.ga.filter(x => x.en === "generate_lead" && /analytics/.test(x.host))).toHaveLength(1);
  const wc = wcLeads(log); expect(wc).toHaveLength(1);
  expect(wc[0]).toMatchObject({ "First name": "Testfirst", "Last name": "Testlast", "Email address": "qa@example.com", "Phone number": "(231) 555-0101" });
  expect(wc[0].wc_client).toContain("ad_id"); // ad ids reach WhatConverts inside the landing page address
  const sent = JSON.stringify([log.meta, log.ga]); expect(sent).not.toMatch(/testfirst|testlast|qa(@|%40|%2540)example|walk-in shower|spouse/i);
  await page.reload(); await page.waitForTimeout(3000); expect(log.meta.filter(x => x.ev === "Lead")).toHaveLength(1);
});

test("test lead: nothing at all reaches Meta or GA4, and WhatConverts logs no lead", async ({ page, context }) => {
  const { log } = await setup(context, { realTrackers: true });
  await page.goto(HOST + "/?test=1"); await page.waitForTimeout(3500);
  for (const n of [0, 1]) { const f = await toContact(page, n); await fillContact(f); await submitBtn(f).click(); await page.waitForURL(/thank-you/); await page.waitForTimeout(3000); await page.goto(HOST + "/"); await page.waitForTimeout(1500); }
  expect(log.zapier.map(z => z.is_test)).toEqual(["yes", "yes"]);
  expect(log.meta).toEqual([]); expect(log.ga.filter(x => x.en)).toEqual([]); expect(wcLeads(log)).toEqual([]);
});
