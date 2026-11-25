# COMP3297A — Group Project: Course Requirements

**Project:** LeaveFlowSE · **Academic year:** 2026–27, Semester 1 · **Team:** G03

## About this document

This is a compact reference to the **course-level project requirements**: what must be delivered, when, how it is assessed, and what responsibilities apply to the team. It can be useful when discussing project scope, planning a release, reviewing a submission, preparing a demo, or checking academic and AI-usage requirements.

**Source:** _COMP3297A Software Engineering — 2026–27 Group Project Specification_ (official three-page PDF). This Markdown document is a summary, **not a new set of development instructions** and not a replacement for the PDF or subsequent Moodle announcements.

**Different documents answer different questions:**

- [`full_spec.md`](./full_spec.md) contains the **G03-specific product requirements and parameters**. It is the relevant reference for leave rules, account behaviour, and other functional requirements.
- **Client clarifications** are recorded under [Follow-up Specs in `full_spec.md`](./full_spec.md#follow-up-specs). Read them alongside the original G03 specification; explicit later clarifications take precedence for the points they address.
- This file covers the **course deliverables, assessment, repository, deployment and academic requirements**.

The [original course PDF](sources/01-project-specification.pdf) and official course updates take precedence over this summary if they differ. The [Requirement Change Memo v1](full_spec.md#v11-requirement-changes) supplies the two v1.1 product changes. This file does not introduce extra product features or prescribe a particular architecture, technology stack, AI workflow, or task breakdown.

## Project setting

**Client:** WorkSmartSE, a simulated client represented by teaching assistants; approximately 40 staff at a small Hong Kong company.

**Background:** Staff leave is currently handled with paper forms, WhatsApp messages and a spreadsheet. LeaveFlowSE is intended to replace this with a web application for applying for leave, handling approvals and accessing leave information.

The initial course-level overview mentions company-email/password sign-in, personal information and leave status, submitting leave applications, approving or rejecting applications, and viewing staff leave records for a chosen date. **The group-specific Full Specification is the basis for implementation and grading after its release on 5 October 2026.** Parameters may differ across groups.

**Client correspondence:** WorkSmartSE.2026@gmail.com

## Repository and deployment requirements

- One **private GitHub repository** per team, named exactly `COMP3297A-2627-G03` for Team G03.
- All project work must be kept in that repository. The official specification states that incorrectly named repositories will not be graded, and work outside the repository will not be considered.
- Required collaborators (original deadline: **30 September 2026, 23:59**):
  - Lecturer: `hkuleoycy`
  - Client: `WorkSmartSE-2026`
- The deliverable is a **web application**. The course does **not** mandate a frontend framework, backend framework, database or programming language.
- AI-assisted development is **permitted and expected**.
- At least one supported deployment option is required:
  - free-tier cloud hosting;
  - a Docker container; or
  - a local machine without a dedicated operating-system requirement.
- The repository must contain **runnable source code** and a **README with complete deployment instructions**. If cloud-hosted, the README must also link to the deployed application.
- Code quality, correctness, security, documentation, repository organisation and appropriate Git workflow are assessed.

## Timeline and deliverables

Dates and times below are those published in the original course PDF; official subsequent announcements may update them.

| Date                   | Stage                                     | What it requires                                                                                                                                                                                                      |
| ---------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **15 Sep 2026, 16:00** | Team formation                            | Teams of **5–6**; initially students could form partial teams of at most 3, subsequently merged by the teaching team.                                                                                                 |
| **23 Sep 2026**        | Client Meeting #1                         | Up to **10 minutes** for requirements elicitation. Meeting timeslots were released 17 Sep, 09:00; selection deadline was 21 Sep, 09:00.                                                                               |
| **30 Sep 2026, 23:59** | Deliverables #1 and repo setup            | A **short, client-readable summary** of elicited user requirements, without engineering vocabulary or acceptance criteria; repository and collaborators set up.                                                       |
| **5 Oct 2026**         | Confirmed requirements                    | Full Specification released; subsequent implementation and Deliverables #2 assessment are based on the **G03-specific** version.                                                                                      |
| **9 Nov 2026, 23:59**  | **Deliverables #2 — Release v1.0**        | Runnable code; README with full deployment instructions and cloud URL if applicable; **user stories with acceptance criteria covering all requirements**.                                                             |
| **11 Nov 2026**        | **Client Meeting #2**                     | **10-minute presentation**, including a **live demo of a specified workflow** (slides alone are insufficient), followed by **10 minutes of Q&A**. Workflow released 9 Nov. The client introduces requirement changes. |
| **25 Nov 2026, 23:59** | **Deliverables #3 — Final Release v1.1**  | Runnable updated product; updated deployment README; updated user stories and acceptance criteria; a **test report** explaining product validation. Includes changes introduced at Meeting #2.                        |
| **27 Nov 2026, 23:59** | Individual Contribution & AI-Usage Report | Each member submits their **own** report through Moodle (not a team submission).                                                                                                                                      |

**Client Meeting #2 timeslots:** released **4 Nov 2026, 09:00**; select a slot by **9 Nov 2026, 23:59**.

## Test report requirements

The [official Test Report Guidelines](sources/03-project-test-plan-memo.pdf)
require a concise account of testing actually performed, not a theoretical test
plan. Submit one `test_report.md` or `test_report.pdf` in the repository root,
no longer than the equivalent of two printed pages. Include:

- A brief testing strategy describing the levels used.
- One or two screenshots or pasted terminal outputs showing successful unit
  test execution, with a test coverage summary.
- A simple checklist of core user stories manually tested and verified.

Exhaustive manual test-case tables are not required. Update the evidence for the
final release; earlier results must retain their original commit and date and
must not be presented as v1.1 validation. The current report covers v1.1 at commit `badf7303`.

## Assessment: 35 marks total

**One project mark equals 1% of the overall COMP3297A course grade.**

| Component                          |  Marks | Assessment focus                                                                                                                                                                                                                        |
| ---------------------------------- | -----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client Meeting #1                  |  **5** | Effective elicitation; professional communication with the client and stakeholders.                                                                                                                                                     |
| Deliverables #1 + repository setup |  **5** | All elicited user requirements **4**; repository setup **1**.                                                                                                                                                                           |
| **Deliverables #2 (v1.0)**         | **10** | User stories and acceptance criteria covering all requirements **3**; functional, secure, bug-free, documented, high-quality source code **4**; complete deployment instructions **2**; repository organisation and Git workflow **1**. |
| **Client Meeting #2**              | **10** | Professional presentation **2**; prepared live demo **4**; demonstrated understanding through Q&A **4**.                                                                                                                                |
| **Deliverables #3 (v1.1)**         |  **5** | Updated deliverables following client feedback **1**; requirement changes incorporated in source, README and user stories **3**; test report demonstrating substantial product validation **1**.                                        |

**Additional grading details:**

- Features **not requested by the client are not graded**.
- Deliverables #2 code will be reviewed for workability and code quality; it must be workable to receive the relevant code marks.
- A missing or incomplete Individual Contribution & AI-Usage Report results in a **3-mark deduction**.

### Late policy

This applies to **deliverables**, not the client meetings. Meeting punctuality contributes to professionalism marks.

| Lateness         | Penalty on the affected deliverable's available marks |
| ---------------- | ----------------------------------------------------- |
| 1 day            | −12.5%                                                |
| 2 days           | −25%                                                  |
| 3 days           | −50%                                                  |
| More than 3 days | No marks                                              |

## Team understanding, contribution and AI policy

- At Client Meeting #2 or a consultation, **any team member can be asked to explain any part of the system**, including code written by another member or generated using AI. “I did not write that part” is not an accepted explanation.
- The default is a shared team mark. Demonstrated free-riding can reduce an individual's project mark, potentially to zero.
- **Every member is expected to make at least one commit** in the repository. Without commits, other evidence is needed to demonstrate meaningful contribution.
- Every student submits an individual report covering **personal contributions, the division of work, and the team's use of AI**.
- **All AI use must be declared** in that report. Assessment concerns honesty and reflection, **not how much or how little AI was used**.
- Undeclared AI-produced work presented as one's own analysis, or copying work between teams, is treated as plagiarism under HKU policy. Both parties involved in copying may be penalised.

## Relationship to other shared references

[`PR_template.md`](./PR_template.md) is the team's **optional writing reference** for communicating changes in pull requests. It is not part of the course specification and does not impose a required PR format.

This document describes **what the course requires**, without choosing **how the team or its agents should implement it**.
