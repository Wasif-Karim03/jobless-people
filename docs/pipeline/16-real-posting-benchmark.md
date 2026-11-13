# Real-posting matching benchmark — 2026-11-11

Continuation of [evaluation consistency](15-evaluation-readiness.md). Nineteen real official postings were fetched: six robotics, six CV/perception and seven backend/full-stack roles across eleven employers. The benchmark notebook (owner-only, not in this copy) contains URLs, source/text hashes, sealed review judgments, compact model results and adjudication. No real job was added, forgotten, tailored or submitted.

## What was exercised

Codex manually reviewed material qualifications against the approved master before the first model pass. Those labels were sealed and withheld from the installed Claude CLI’s configured remote model. Both passes used the same captured posting text and a text-only adapter around shared/evaluate/personal policy. No tools, MCP, company research, session persistence or application records. The adapter produces a compact diagnostic rather than a full production report. Thus it tests a bounded reasoning path, not the complete agent/store/phone system. Review judgments are not independent human/recruiter labels or hiring outcomes.

Workflow freshness is separate from conditional qualification fit: four timestamps are within the configured 30-day window, ten are older, five unknown. Fetched does not prove active acceptance. Known old/undated postings were retained solely as diagnostic cases; normal queue rules remain. A cached WHOOP result absent from its live board was recorded and replaced with a distinct freshly verified Growth requisition, never assumed migrated by title alone.

## Repairs informed by the test

1. **Lever lost critical text.** Its intro-only description omitted requirements and additional sections. On two real Palantir postings, the old description lacked the clearance language; the corrected full descriptions retain it. Shared HTML conversion keeps its original discovery cap by default, with an explicit opt-out for full Lever sections. Synthetic provider-to-visa-filter regression verifies a late restriction can reach the real eligibility filter. No new scraper dependency.
2. **Low score could erase an unresolved opportunity.** Aurora Perception received Research first but a provisional score below the keep bar. The prior flow would write scored-low rejection memory anyway. Evaluation/worker guidance now skips with an evidence question without rejection memory when material unknowns govern that decision. This is a prompt rule, not semantic enforcement by the store.
3. **Unknown evidence became hard blockers.** Some baseline outputs put unverified qualifications into hard_stops while calling them unresolved. Guidance now reserves hard_stops for confirmed fact conflicts/unmet gates and places evidence questions in soft_gaps. It also requires summary/table agreement.
4. **Examples and experience caps.** Clarified that technology examples are not automatically cumulative requirements, an interest in Kafka/AWS is not a demand for production mastery, and paid part-time work cannot silently disappear from maximum-experience accounting. Treatment of part-time work may need employer clarification.

## Reading the results

Recommendation agreement is only agreement with Codex's prewritten acceptable sets. It must not be marketed as an ATS score, recruiter validation or general matching accuracy. Required/preferred distinctions, eligibility alternatives, invented claims and workflow consequences matter separately from score agreement. Retain disagreements rather than adjusting the original labels after seeing predictions.

Representative review implications:

- WHOOP Backend Growth has direct Java/API/SQL/testing overlap and explicitly accepts internships/projects; immediate availability and sponsorship remain questions.
- Amazon Robotics Early Career has a plausible software/robotics overlap; its title year alone does not establish a graduation restriction. Publication date and other unresolved conditions still prevent automatic queueing.
- The US Stripe requisition differs from the Bengaluru one. Completion by summer 2027 is not completion specifically in 2027; experience-cap applicability remains a question.
- Aurora Perception has a bachelor's-plus-experience alternative, but 3D tracking and qualifying tenure need evidence.
- Zipline's generic perception title hides senior/staff requirements in the body. Waymo's PhD internship is outside the stated full-time target. Relevant keywords do not erase those distinctions.
- Palantir clearance wording and Rendezvous export-authorization alternatives require specific review, not citizenship guesses or automatic legal conclusions.

## Observed comparisons

| Pass | Completed | Agreement with sealed review | Contract failures |
|---|---:|---:|---:|
| Baseline | 19 | 17/19 | 0 |
| First revision | 19 | 15/19 | 0 |
| Scope/evidence correction, targeted subset | 9 | 8/9 | 0 |
| Preferred-credential wording control | 1 | 1/1 | 0 |

These denominators differ. The targeted result is not a 19-case final accuracy claim. First-revision caution caused two confirmed-scope mistakes; the targeted rerun corrected them. C1 remains a reviewer/model disagreement about a missing advanced-degree claim; both versions withhold Apply. The original labels remain unchanged. Valid contracts in every pass did not prevent semantic errors.

The table preserves each pass; “—” means not rerun under the scope correction. Qualification recommendations assume later freshness verification. None is an application instruction.

| Posting | Sealed reviewer | Baseline | First revision | Targeted scope correction |
|---|---|---|---|---|
| [R1: Amazon — Software Development Engineer, ROBOTICS, Early Career - 2027](https://www.amazon.jobs/en/jobs/10567489/software-development-engineer-robotics-early-career-2027) | Research first | Research first | Research first | — |
| [R2: Rendezvous Robotics — Flight Software Engineer (Early Career)](https://job-boards.greenhouse.io/rendezvousrobotics/jobs/4464270009) | Research first | Research first | Research first | Research first |
| [R3: Physical Intelligence — Robotics Software Engineer](https://jobs.ashbyhq.com/physicalintelligence/f6bee7a7-57ae-4ec1-9276-ae3bcbdc7327) | Research first | Skip | Research first | Research first |
| [R4: Intrinsic — Robotics Software Engineer - Grasping](https://job-boards.greenhouse.io/intrinsicrobotics/jobs/6185817004) | Skip | Skip | Skip | — |
| [R5: Aurora — Software Engineer II,  Vehicle Platform Integrations ](https://jobs.ashbyhq.com/aurora-operations-inc/ff34b18b-13f5-459f-8513-d6da360087f5) | Skip | Skip | Skip | — |
| [R6: Skydio — Autonomy Software Engineer](https://www.skydio.com/jobs/a48fe41b-030b-4f11-bf25-df7446151854) | Research first | Skip | Skip | Research first |
| [C1: Skydio — Autonomy Engineer - Deep Learning](https://www.skydio.com/jobs/cc83824e-a1cd-4bc7-9206-7264da9fbd61) | Skip | Skip | Research first | Research first |
| [C2: Aurora — Software Engineer II, Perception](https://jobs.ashbyhq.com/aurora-operations-inc/70b6130c-1207-47bc-8bba-06ad3a1d4154) | Research first | Research first | Research first | Research first |
| [C3: Waymo — Machine Learning Engineer, Perception, Vision-Language Models](https://job-boards.greenhouse.io/waymo/jobs/7488508) | Research first | Skip | Skip | Skip |
| [C4: Zipline — Autonomy Droid Perception SWE - Onboard Systems](https://job-boards.greenhouse.io/flyzipline/jobs/7811676003) | Skip | Skip | Skip | — |
| [C5: Waymo — 2027 Summer Intern, PhD, Machine Learning, Computer Vision](https://job-boards.greenhouse.io/waymo/jobs/8202025) | Skip | Skip | Research first | Skip |
| [C6: Intrinsic — Software Engineer, Perception](https://job-boards.greenhouse.io/intrinsicrobotics/jobs/5991885004) | Skip | Skip | Research first | Skip |
| [B1: Palantir — Software Engineer, New Grad](https://jobs.lever.co/palantir/c34b424e-caf2-455a-b104-ae1096ccca29) | Research first | Research first | Research first | — |
| [B2: WHOOP — Software Engineer I (Backend, Growth)](https://jobs.ashbyhq.com/whoop/d31312c2-236a-45f1-8da7-61a7ca8d1622) | Research first | Research first | Research first | Research first |
| [B3: Stripe — Software Engineer, New Grad](https://stripe.com/careers/listing/software-engineer-new-grad/8130876) | Skip | Skip | Skip | — |
| [B4: Intrinsic — Full Stack Software Engineer - Rust](https://job-boards.greenhouse.io/intrinsicrobotics/jobs/6187830004) | Research first | Skip | Skip | — |
| [B5: Aurora — Software Engineer II, Pipeline Automation & Acceleration](https://jobs.ashbyhq.com/aurora-operations-inc/c36ef4c7-5c51-42f3-946f-55f51a54e693) | Research first | Research first | Research first | — |
| [B6: Palantir — Forward Deployed Software Engineer, New Grad - US Government](https://jobs.lever.co/palantir/cbe90327-3e6e-451c-a54c-1d3cbcef5aeb) | Research first | Research first | Research first | — |
| [B7: Stripe — Software Engineer, New Grad](https://stripe.com/careers/listing/software-engineer-new-grad/8128744) | Research first | Research first | Research first | — |

Follow-up: [evaluation handoff enforcement](17-evaluation-handoff.md) now adds command-level checks for declared unresolved requirements and scored-low rejection. The benchmark above remains historical and unchanged.

## Verification and remaining limits

The full Jobs suite passes 2,178 tests; the strengthened focused Lever checks pass 28. Actual browser extraction succeeds for representative Greenhouse (Rendezvous), Ashby (WHOOP) and Skydio pages. Approved runtime installation remains unchanged. Inventory and private-term review are refreshed before commit.

This is a deliberately selected small sample, not random market sampling. There is no held-out independent human benchmark, repeated-run stability study or outcome calibration. Raw employer text and full model outputs stay under OS temp rather than becoming committed caches. A fresh capture can change; source hashes distinguish snapshots. Final pipeline PDF compilation and a physical-phone end-to-end hunt remain outside this work. The model can still make semantic mistakes despite valid report shape.
