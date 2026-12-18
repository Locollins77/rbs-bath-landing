// Serves the local files as https://go.rainbowbathandshower.com and intercepts everything else.
// NOTHING leaves this computer except downloads of the public Google, Meta and WhatConverts scripts and fonts:
// (realTrackers, Chromium only) every send to Zapier, Meta, Google Analytics or WhatConverts is recorded here and answered with a fake reply.
const fs = require("fs"), path = require("path");
const SITE = path.resolve(process.env.SITE_DIR || path.join(__dirname, "..", ".."));
const HOST = "https://go.rainbowbathandshower.com";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg" };
const DOWNLOADS = [/^https:\/\/www\.googletagmanager\.com\/(gtm\.js|gtag\/js)/, /^https:\/\/connect\.facebook\.net\//,
  /^https:\/\/s\.ksrndkehqnwntyxlhgto\.com\/162966\.js/, /^https:\/\/fonts\.(googleapis|gstatic)\.com\//];

const FAKE_FBEVENTS = `(function(){ function send(a){ a=[].slice.call(a); if(!/^track/.test(a[0]))return; var s=/Single/.test(a[0]); var o=a[s?4:3]||{};
  new Image().src="https://www.facebook.com/tr/?id="+(s?a[1]:"ALL")+"&ev="+a[s?2:1]+"&eid="+(o.eventID||"")+"&cd="+encodeURIComponent(JSON.stringify(a[s?3:2]||{})); }
  fbq.queue.splice(0).forEach(send); fbq.callMethod=function(){send(arguments)}; })();`;

async function setup(context, opts = {}) {
  const log = { zapier: [], meta: [], ga: [], wc: [], other: [] };
  const state = { zapier: opts.zapier || "ok" };
  await context.route("**/*", async route => {
    const req = route.request(), url = req.url(), u = new URL(url), body = req.postData() || "";
    if (u.origin === HOST) {
      let p = decodeURIComponent(u.pathname); if (p.endsWith("/")) p += "index.html";
      const f = path.join(SITE, p);
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
      let out = fs.readFileSync(f);
      // second safety layer: even if a request escaped, it would go to an address that doesn't exist
      if (p === "/config.js") out = String(out).replace(/hooks\.zapier\.com\/hooks\/catch\/[^"]+/, "hooks.zapier.com/hooks/catch/0/TEST/") + (opts.config ? "\nObject.assign(RBS_CONFIG," + JSON.stringify(opts.config) + ");" : "");
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: out });
    }
    if (u.hostname === "hooks.zapier.com") {
      log.zapier.push(Object.fromEntries(new URLSearchParams(body)));
      if (state.zapier === "fail") return route.abort("failed");
      if (state.zapier === "hang") return; // never answers
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"status":"success"}' });
    }
    // Meta's real script ignores automated browsers, so this stand-in reports every event the GTM tags ask it to send
    if (u.hostname === "connect.facebook.net" && opts.realTrackers)
      return route.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_FBEVENTS });
    if (DOWNLOADS.some(r => r.test(url)) && req.method() === "GET") {
      if (!opts.realTrackers && !/fonts\./.test(u.hostname)) return route.abort("blockedbyclient");
      return route.continue();
    }
    const sent = { url, body };
    if (/facebook\.com$/.test(u.hostname)) {
      const q = new URLSearchParams(u.search); new URLSearchParams(body).forEach((v, k) => q.set(k, v));
      const multi = body.match(/name="ev"\r?\n\r?\n([^\r\n]+)/);
      log.meta.push({ ev: q.get("ev") || (multi && multi[1]), eid: q.get("eid"), text: decodeURIComponent(url + " " + body.replace(/%(?![0-9a-f]{2})/gi, "%25")) });
    } else if (/google|doubleclick/.test(u.hostname)) {
      const lines = body ? body.split("\n") : [""];
      lines.forEach(l => { const q = new URLSearchParams(u.search); new URLSearchParams(l).forEach((v, k) => q.set(k, v)); log.ga.push({ en: q.get("en"), host: u.hostname, raw: url + " " + l }); });
    } else if (/ksrndkehqnwntyxlhgto/.test(u.hostname)) log.wc.push(sent);
    else log.other.push(sent);
    return route.fulfill({ status: 200, contentType: "text/plain", body: "", headers: { "access-control-allow-origin": "*" } });
  });
  return { log, state };
}

const LEAD = { first: "Testfirst", last: "Testlast", email: "qa@example.com", phone: "(231) 555-0101" };
const form = (page, n = 0) => page.locator("[data-funnel]").nth(n);
async function toContact(page, n = 0, zip = "49684") {
  const f = form(page, n);
  await f.locator("[name=zip]").fill(zip); await f.locator(".btn").click();
  for (let i = 0; i < 4; i++) { await f.locator(".step-n", { hasText: `Step ${i + 1} of` }).waitFor(); await f.locator(".choice").first().click(); }
  await f.locator("[name=first_name]").waitFor();
  return f;
}
async function fillContact(f, lead = LEAD) {
  await f.locator("[name=first_name]").fill(lead.first); await f.locator("[name=last_name]").fill(lead.last);
  await f.locator("[name=email]").fill(lead.email); await f.locator("[name=phone]").fill(lead.phone);
}
const submitBtn = f => f.locator(".btn");
const events = page => page.evaluate(() => [...(window.dataLayer || []), ...(window.rbsTestLog || [])].filter(e => e && typeof e.event === "string" && !e.event.startsWith("gtm.")).map(e => ({ ...e })));
module.exports = { setup, toContact, fillContact, submitBtn, events, form, HOST, LEAD };
