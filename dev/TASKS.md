# Bath landing page: running checklist

Last updated: Dec 17, 2026. This repo is public, so keep secrets, lead details, internal notes and unannounced
promotions out of this file. Those live in `internal/` (local only, not in Git).

**Rule: nothing goes to `main` (the live page) without Lauren's approval.**

## Phase 1: tracking and form (branch `phase-1-tracking-and-form`)
- [x] Test mode sends no Meta or GA4 events and creates no WhatConverts lead
- [x] Test mode sticks through the form and thank-you page, shows a banner, has an exit link
- [x] Form funnel events (step names only, no answers or contact details)
- [x] Visible labels on ZIP and all contact fields, autofill hints kept
- [x] Consent line always uses the submit button's exact words (`SUBMIT_LABEL` in config.js)
- [x] campaign_id, adset_id, ad_id captured and sent with the lead
- [x] WhatConverts: bottom form, Enter key and blank-tap problems fixed
- [x] Failed send can no longer leave a lead ID behind
- [x] Automated tests (`dev/tests`)
- [ ] Lauren reviews and approves going live
- [ ] Publish, then check the live page
- [ ] GTM: import form funnel tag and publish (needed before funnel events show in GA4)
- [ ] GTM: Meta tag settings update
- [ ] GA4: register the custom dimensions
- [ ] Zapier: add ad IDs to the lead email
- [ ] Manual phone tests (list below)

## Phase 2: server side (nothing built)
- [x] Architecture, cost and test plan written
- [ ] Lauren approves the plan
- [ ] Build and test on staging
- [ ] Meta server events: BLOCKED until the full tracking plan is reviewed
- [ ] Ad IDs in live Meta ad URLs: BLOCKED until the full tracking plan is reviewed

## Phase 3: copy and design (branch `phase-3-copy`, held)
- [x] Promotion text, on/off in config.js
- [x] Traverse City address, showroom hours, phone hours
- [x] Project options cover all services
- [ ] Final promotion wording: BLOCKED until Lauren confirms it
- [ ] Wet-area-only wording (no full bathroom remodels, refinishing, repairs or product-only sales)
- [ ] Headline options, early "Since 1987" trust section, form heading and button wording
- [ ] 3 to 6 month timeline option
- [ ] Hidden video section (filming in January)
- [ ] Warranty wording

## Phase 4: wider checks
- [ ] Lighthouse speed check, image sizes
- [ ] Firefox (won't start on the test PC)
- [ ] Error messages announced to screen readers

## Manual phone tests (can't be automated)
Open `https://go.rainbowbathandshower.com/?test=1` after Phase 1 is live. Check the yellow banner, finish the form,
check autofill, check the keyboard doesn't cover the button, and check the thank-you page keeps the banner.
- [ ] iPhone Safari   - [ ] iPhone Chrome   - [ ] Android Chrome   - [ ] Samsung Internet
- [ ] Facebook app   - [ ] Instagram app   - [ ] iPad

## Form funnel events
| Event | When | Extra fields |
|---|---|---|
| `quote_form_start` | first tap into a ZIP box | form_location |
| `zip_completed` | ZIP accepted | form_location |
| `form_step_completed` | a question is answered, once per step | step_number, step_name |
| `form_validation_error` | an error message is shown | step_name, error_field, error_type |
| `form_submit_attempt` | final button pressed | form_location |
| `form_submit_sent` | lead sent, or no reply in 4 seconds | submit_result: sent / timeout |
| `form_submit_failure` | send failed | submit_result |
| `generate_lead` (existing) | thank-you page after a submit | event_id |

## Going live and rolling back
- When app.js or config.js changes, bump the `?v=` number in index.html and thank-you/index.html.
- Roll back: `git revert` the merge on `main` and push. The old page is back in a few minutes.
- Run the tests: `cd dev`, `npm ci`, `npx playwright install`, `npm test`. They never send anything real.
