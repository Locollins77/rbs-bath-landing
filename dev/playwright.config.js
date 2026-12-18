// Run:  cd dev && npm ci && npx playwright install chromium firefox webkit && npm test
// SITE_DIR=<folder> tests another copy of the site (for example an export of main) instead of this branch.
const { defineConfig, devices } = require("@playwright/test");
// Chromium can't reach these at all, even if an intercept were missed
const SAFE = { launchOptions: { args: ["--host-resolver-rules=" + ["www.facebook.com", "*.google-analytics.com", "analytics.google.com", "stats.g.doubleclick.net", "hooks.zapier.com"].map(h => "MAP " + h + " 127.0.0.1").join(",")] } };
module.exports = defineConfig({
  testDir: "./tests", timeout: 60000, retries: 0, workers: 3, reporter: [["list"]],
  use: { serviceWorkers: "block" },
  projects: [
    { name: "chrome-desktop", use: { ...devices["Desktop Chrome"], ...SAFE } },
    { name: "real-chrome", use: { ...devices["Desktop Chrome"], ...SAFE, channel: "chrome" } },
    { name: "real-edge", use: { ...devices["Desktop Edge"], ...SAFE, channel: "msedge" } },
    { name: "ipad-emulated", use: { ...devices["iPad (gen 7)"] } },
    { name: "firefox-desktop", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit-desktop", use: { ...devices["Desktop Safari"] } },
    { name: "android-emulated", use: { ...devices["Pixel 7"], ...SAFE } },
    { name: "iphone-emulated", use: { ...devices["iPhone 14"] } },
    { name: "small-phone-360", use: { ...devices["Pixel 7"], ...SAFE, viewport: { width: 360, height: 640 } } }
  ]
});
