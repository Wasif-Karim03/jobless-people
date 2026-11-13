# Owner-invoked application helper

The owner explicitly expanded the workflow to include a personal browser extension that collects an editable profile and helps enter application fields. This is a narrowly separated component, not restoration of autonomous application workers. Root AGENTS.md records the exception; `jobs/config/workflow-policy.json` and its enforced packets-only helpers remain unchanged.

Implementation and installation: [extension README](../../chrome-extension/README.md).

## Data and actions

The Manifest V3 extension uses only activeTab, scripting and storage. It has no permanent host permissions, background site scanner, remote service or remote code. The profile editor validates known fields, imports/exports JSON and stores it locally with trusted-extension-context access. A packager checks the approved personal-profile hash, creates generic extension code and a separate owner-only profile seed under `~/Desktop/Jobless People Application Helper/`. The profile is excluded from the code ZIP and repository. It excludes unknown street/postal, eligibility, compensation, start-date and demographic answers.

After the owner invokes the popup, it scans accessible labels on the main document and open shadow roots. Exact known labels propose existing approved values. Custom answers require an exact question and exact URL, including query/fragment; a company-specific motivation answer cannot silently transfer across URLs. The popup previews a selection checklist before any write. Only selected values enter the content script. Existing values are preserved; changed element identity, label/options/form action or application URL/title/heading refuses stale filling. Dropdowns require one exact option, never fuzzy selection. Native input/change events are followed by delayed read-back; failed retention is reported. Undo restores only values that still match the last autofill and same context.

The extension does not click navigation or submission controls, synthesize Enter, fill password/file/consent/demographic controls, solve CAPTCHA or upload files. The owner gets PDFs from the existing dashboard/job folders and submits personally. Websites may run their own autosave logic in response to input; this helper is not OS/browser-level isolation.

## Verification and limits

Fictional fixtures cover matching and negation, URL-bound answers, native dropdowns, preservation of existing entries, changed context/labels, events/read-back rejection, undo, open shadow roots and hidden/password/file exclusions. Actual unpacked Chromium verifies extension startup, profile import/save/persistence and popup identity. No employer site was filled and no application submitted in development.

Initial limits: exact English labels, native controls, main frame/open shadow roots. Custom comboboxes (common in Workday), radio groups, dates/numeric inputs and cross-origin frames remain manual. No Chrome Web Store release, Chrome-profile preference modification, automatic phone/web profile sync or claim of universal ATS compatibility. The owner must load the unpacked extension in their own Chrome using its supported Developer mode UI. Installation instructions and a private importable profile are packaged for that step.

Use `node --test chrome-extension/tests/*.test.mjs` and `node chrome-extension/package.mjs` from the repository root with the project’s Node runtime and Playwright installed. See [extension validation](application-helper-validation.json) for actual counts and source fingerprints. Extension tests are currently a separate explicit suite, not silently counted in the Jobs test total.

2026-11-13 audit follow-up: matching, section, sign-in, undo and packaging hardening are recorded in [chapter 33](33-audit-hardening.md).
