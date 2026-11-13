# Jobless People — Application Helper

A personal Chrome Manifest V3 extension for owner-invoked application assistance. It is separate from the phone/Mac job-search workers, which retain their packets-only policy. It does not run in the background on employer sites.

## Install on your laptop

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension` folder under `~/Desktop/Jobless People Application Helper/`.
3. Pin **Jobless People — Application Helper** from Chrome’s extensions menu.
4. Open the extension and choose **Edit profile → Import profile**. Select the adjacent `Your_Application_Profile.json`, check the fields, and **Save profile**.
5. On an application page, click the extension → **Review this page**. Review/uncheck the proposed values, then **Fill selected fields**. Review the form and submit it yourself.

Do not load the ZIP directly as an unpacked extension; use the folder. To move laptops, copy the extension folder or unzip the code ZIP, then import your separately exported profile. Changes in the profile editor stay local to that browser. Chrome Web Store publication/signing and automatic dashboard synchronization are not included.

## What the first version does

- Editable/importable/exportable contact, location, link, current employment and education fields.
- Accessible-label matching for standard text/email/tel/URL fields, textareas and native single-select dropdowns. Open shadow-root controls are scanned.
- Exact-question saved answers restricted to the exact application URL, including query and fragment. This prevents a company-specific answer being silently reused for another application.
- Preview/checklist before filling; existing values preserved; changed fields or labels refused; only one exact matching dropdown option accepted.
- Input/change events with delayed read-back; failures reported; Undo restores only values that have not changed since autofill.
- Local storage with trusted-extension-context access; no remote AI service, telemetry, permanent all-sites permission, background content script or automatic collection from other websites.

It does not navigate, click Next/Submit, fill credentials, choose consents/signatures/demographics, handle CAPTCHA, or upload files. The owner attaches the reviewed résumé and letter from the existing job folder/dashboard. Pages may react to input with their own autosave behavior; this is not browser-level prevention of a site’s own network activity.

Custom Workday/React combobox widgets, radio groups, multi-selects, dates/numeric controls and cross-origin embedded forms currently need manual input. Unsupported/ambiguous labels remain unmatched. Fields with no accessible label or placeholder are never matched by their code name. Profile values are refused in Reference, Emergency-contact, Referrer and similar sections, and a value that would fill several fields (repeated education or employment entries) is left to you. Sign-in steps, and fields with login or one-time-code autocomplete, are never offered. These are concrete initial limits, not a claim of universal ATS support. Profile information is stored locally, not encrypted by this extension; use a trusted browser profile.

## Rebuild and verify

With Node and the existing `jobs/node_modules/playwright` installed:

```
node --test chrome-extension/tests/*.test.mjs
node chrome-extension/package.mjs
```

The packager checks the personal profile against its approval hash, creates a generic unpacked/code-ZIP extension and puts the owner’s approved profile in a separate private JSON file. Address/postal code, eligibility, salary, specific start date and demographic answers are not inferred.

Tests run fictional data only: exact/negated matching, context-bound answers, form mutation, native dropdown ambiguity, events/read-back, existing values, password/hidden/file exclusions, undo and actual unpacked Chromium extension/profile/popup loading. No employer site or real application was filled during development. Installed Google Chrome toolbar interaction and individual real ATS widgets remain to be checked by the owner.

Primary references: [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [scripting API](https://developer.chrome.com/docs/extensions/reference/api/scripting), [storage API](https://developer.chrome.com/docs/extensions/reference/api/storage).
