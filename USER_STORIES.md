# LeaveFlowSE user stories

WorkSmartSE has about 40 staff. Today, someone who wants time off fills in a paper form or sends a WhatsApp message, the Approver replies, and the result goes into a spreadsheet. Nobody can see their real balance without asking, and two overlapping requests are only noticed if someone remembers.

LeaveFlowSE replaces that with one web application. These stories describe version 1.1, covering the G03 Full Specification, its four follow-up clarifications and the [Requirement Change Memo v1](Agents/docs/full_spec.md#v11-requirement-changes). [The coverage table](#requirements-coverage) maps sources to stories. Ticket numbers are the GitHub issues that built each story: #67 to #76 for the v1.1 changes. [test_report.md](test_report.md) records how the stories were verified.

## How to read this document

The stories follow two people through a working week.

**Alice Chan** is a staff member in Engineering. She applies for leave and keeps track of it.

**Kevin Lau** is the Approver, the only one in the company. He creates accounts and decides applications. He is also an employee, so he can apply for leave like anyone else.

Each story states who wants what and why, then lists acceptance criteria. A story is done only when every criterion holds. Criteria use the form "given a situation, when something happens, then this is the result". Where a rule turns on a limit, a table shows the values on both sides of it.

**Unless a criterion says otherwise, today is Monday 2 November 2026 in Hong Kong.** Leave periods include both their first and last day.

Alice, Kevin and their colleagues Brian Wong and Chloe Lee are also the accounts in the [demo database](README.md#try-it-with-demo-data), and many examples below use its leave records. The application itself always uses the real date, so results that depend on today can differ from these examples when you run it on another day.

Criteria marked **[Proposed]** rest on a team interpretation the client has not confirmed yet. [Open interpretations](#open-interpretations) lists them.

Version 1.1 follows the [client's answers of 16 November 2026](Agents/docs/full_spec.md#v11-client-clarification). Where they leave a choice open, the team's choice is labelled as a team convention.

### What each status means

An application is always in one of five states. Only Annual and Sick leave hold days from a balance. Special leave never uses either balance, but its dates still block the person's own overlapping requests.

| Status | Meaning | Holds days from the balance | Blocks overlapping dates | Applicant can edit | Applicant can cancel |
| --- | --- | --- | --- | --- | --- |
| Pending | Waiting for the Approver | Yes | Yes | Yes | Yes |
| Approved | Accepted by the Approver | Yes | Yes | No | Only until the day before it starts |
| Auto-approved | Accepted automatically, without the Approver | Yes for Annual; Special uses no balance | Yes | No | Only until the day before it starts |
| Rejected | Refused by the Approver | No | No | No | No |
| Cancelled | Cancelled by an authorized person | No | No | No | No |

## Stories at a glance

| Part | Stories |
| --- | --- |
| [1. Getting in](#1-getting-in) | US-01 Sign in, US-02 One Approver from day one, US-03 Create an account, US-04 Edit an account |
| [2. Knowing who you are](#2-knowing-who-you-are) | US-05 View my profile |
| [3. Seeing where you stand](#3-seeing-where-you-stand) | US-06 My leave figures, US-07 My leave history, US-08 Applications waiting |
| [4. Asking for time off](#4-asking-for-time-off) | US-09 Annual leave, US-10 Sick leave, US-11 Counting days, US-12 Long leave needs a reason, US-13 No overlaps, US-14 Stay within the balance, US-15 After submitting |
| [5. Changing your mind](#5-changing-your-mind) | US-16 Edit a pending application, US-17 Cancel a pending application, US-18 Cancel approved future leave |
| [6. Making the decision](#6-making-the-decision) | US-19 Review the queue, US-20 Approve or reject, US-21 Decide my own leave |
| [7. Looking up a date](#7-looking-up-a-date) | US-22 Leave records for a date |
| [8. Requirement changes](#8-requirement-changes) | US-23 Short annual auto-approval, US-24 Special leave, US-25 Approver cancellation |

---

## 1. Getting in

The system starts with exactly one account, Kevin's. Nobody can sign up. Everyone else gets an account because Kevin created it, and that is how the company knows every account belongs to a real employee.

### US-01: Sign in

**As a** staff member or the Approver, **I want** to sign in with my company email and password, **so that** only I can see my leave and act on it.

*Source: Full Spec §1. Tickets: #7, #20.*

1. Given Alice has an account, when she enters her email and correct password, then she is signed in and arrives at her dashboard.
2. Given Alice has an account, when she enters her email in different capitals, such as `Alice.Chan@example.com`, then she can still sign in.
3. Given someone enters a wrong password or an email with no account, when they try to sign in, then they stay signed out and see the same error either way, so the page does not reveal which emails exist.
4. Given nobody is signed in, when someone opens any page other than sign-in, then they are taken to the sign-in page and see no personal data.
5. Given Alice is signed in, when she signs out, then she returns to the sign-in page and cannot see her leave until she signs in again.
6. Given Alice is a Staff user, when she looks for Approver features or opens their addresses directly, then she is refused and sees no other person's data.
7. Given Kevin signs in, then he has everything Alice has, plus the Approver features.

### US-02: One Approver from day one

**As** WorkSmartSE, **I want** the system to be deployed with exactly one Approver account already in place, **so that** someone can create the other accounts and every application has one person to decide it.

*Source: Full Spec §1, Follow-up 3 and 4(a). Ticket: #6.*

1. Given a new deployment with the Approver's details configured, when the system is set up, then one Approver account exists and can sign in.
2. Given the Approver account exists, when the system is set up again or restarted, then no second Approver appears and the existing account does not change.
3. Given Kevin creates an account, then it is always a Staff account. The application offers no way to create a second Approver.
4. Given Kevin edits any account, then the application offers no way to change a role, and the Approver account cannot be demoted, deactivated or deleted.

### US-03: Create a staff account

**As** the Approver, **I want** to create an account for a new staff member, with an initial password, **so that** they can start using the system.

*Source: Full Spec §1 and §2, Follow-up 4(b) and 4(d). Tickets: #8, #22.*

The client left the initial-password method open (Follow-up 4(b)). The team's choice is that Kevin types it himself and passes it on in person. The application sends no email.

1. Given Kevin enters an email, name, birthday, staff ID, department, year joined and initial password, when he creates the account, then it appears in the account list as a Staff account with quotas of 12 annual and 14 sick days.
2. Given the new account exists, when its owner signs in with that email and initial password, then sign-in succeeds.
3. Given any of the seven fields is empty, when Kevin tries to create the account, then it is not created and the missing field is identified.
4. Given `alice.chan@example.com` already has an account, when Kevin creates another with that email, in any capitalisation, then it is refused with an error on the email field.
5. Given Kevin enters an invalid value, such as a badly formed email, a birthday that is not in the past, a year joined after this year, or a password that is too weak, when he tries to create the account, then it is refused with an error on that field.
6. Given Alice is a Staff user, then she cannot create accounts. Given nobody is signed in, then no registration page exists.

### US-04: Edit an account

**As** the Approver, **I want** to edit any account's details, **so that** records stay correct when someone moves department, changes name or forgets their password.

*Source: Full Spec §1, Follow-up 4(c) and 4(d). Tickets: #8, #22.*

1. Given Kevin opens an account, including his own, when he changes the email, name, birthday, staff ID, department or year joined, then the new values are saved and shown everywhere that person appears.
2. Given Kevin clears any of those fields, when he saves, then the change is refused, because all fields stay mandatory.
3. Given Kevin changes an email to one another account already uses, in any capitalisation, when he saves, then the change is refused with an error on the email field.
4. Given Alice has leave records, when Kevin changes her email, then she signs in with the new email and all her records are still hers.
5. Given Alice forgot her password, when Kevin sets a new one, then she can sign in with it and the old one stops working.
6. Given Kevin edits an account, then the 12-day and 14-day quotas are not editable, because they are the same for everyone.
7. Given Alice is a Staff user, then she cannot edit any account, including her own.

---

## 2. Knowing who you are

### US-05: View my profile

**As a** staff member or the Approver, **I want** to see my personal details and yearly entitlements, **so that** I can check they are correct and know how much leave I get.

*Source: Full Spec §2. Tickets: #7, #21.*

1. Given Alice is signed in, when she opens her profile, then she sees her email, birthday, name, staff ID, department and year joined.
2. Given Alice opens her profile, then she sees her entitlements of 12 days of annual leave and 14 days of sick leave per calendar year.
3. Given Alice opens her profile, then the details are read-only. If something is wrong, she asks Kevin to correct it.
4. Given Alice is signed in, then she sees only her own profile.

---

## 3. Seeing where you stand

The first thing Alice wants after signing in is her position: how many days she has left and what happened to her requests. Kevin wants the same, plus how much is waiting for him.

### US-06: My leave figures

**As a** staff member or the Approver, **I want** my dashboard to show my leave figures when I sign in, **so that** I know what I can still take without asking anyone.

*Source: Full Spec §3. Tickets: #17, #24.*

The balance counts days as soon as they are requested, not when they are approved. For example, suppose Alice has these annual applications this year:

| Application | Days | Status | Effect on the 12-day quota |
| --- | --- | --- | --- |
| 10 to 12 Nov | 3 | Pending | Held |
| 20 to 21 Nov | 2 | Approved | Held |
| 15 to 19 Nov | 5 | Rejected | Returned |
| 10 to 11 Nov | 2 | Cancelled | Returned |

Her remaining annual balance is 12 - 3 - 2 = **7 days**.

1. Given Alice signs in, when her dashboard opens, then it shows her annual leave quota, remaining annual leave balance and sick days taken this year.
2. Given the applications in the table above, then the dashboard shows a quota of 12 and a remaining balance of 7.
3. Given leave falls in a different calendar year, then it does not change this year's remaining balance. **[Proposed: P1]**
4. Given Alice has Approved sick leave from 1 to 3 Nov and today is 2 Nov, then sick days taken is 2, counting only days that have already happened. **[Proposed: P2]**
5. Given Alice has Pending, Rejected, Cancelled or future Approved sick leave, then none of those days count as taken. **[Proposed: P2]**
6. Given any action changes a figure, such as a submission, an edit, a cancellation or a decision, when Alice next views her dashboard, then it shows the new figure without a manual page reload.
7. Given the figures cannot be loaded, then the dashboard says so and offers a retry instead of showing old or invented numbers.

### US-07: My leave history

**As a** staff member or the Approver, **I want** to see my leave applications and their status from my dashboard, **so that** I can follow each request without asking the Approver.

*Source: Full Spec §3. Tickets: #17, #25.*

1. Given Alice is signed in, when she views her dashboard, then her five newest applications show their type, start date, end date, number of days and current status, with a link to all of them.
2. Given Kevin has decided an application and left a comment, when Alice views it, then she sees the decision and the comment.
3. Given Alice has applications in several statuses and years, then all of them appear, including Rejected and Cancelled ones. **[Proposed: P3]**
4. Given other staff have applications, then Alice's history never shows them. This applies to Kevin's own history too.
5. Given Alice has never applied, then the history explains that there is nothing yet instead of showing an empty table.
6. Given an application can currently be edited or cancelled, then the history offers that action. Given it cannot, then the action is not offered.

### US-08: Applications waiting for me

**As** the Approver, **I want** my dashboard to also show how many applications are waiting for approval, **so that** I know at a glance whether anyone is waiting on me.

*Source: Full Spec §3. Tickets: #18, #24, #73.*

1. Given 4 applications are Pending across all staff, including Kevin's own, when Kevin opens his dashboard, then it shows 4 waiting.
2. Given the number shown is 4, when Kevin opens his approval queue, then the queue has the same 4 applications.
3. Given Kevin approves or rejects one, or a Pending application is cancelled, when he next views the dashboard, then the number has gone down by one.
4. Given someone submits an application that becomes Pending, when Kevin next views the dashboard, then the number has gone up by one. Auto-approved submissions leave the number unchanged.
5. Given Alice is a Staff user, then her dashboard shows no such number.

---

## 4. Asking for time off

Alice picks a type, two dates and, if she wants, a reason. The system checks the rules before accepting the application, so a bad request never reaches Kevin. US-09 to US-14 are those rules, and US-15 is what happens once an application is accepted.

Whichever rule fails, the result is the same: the application is not saved, the balance does not change, Alice sees which rule failed, and her entries stay on the form so she can fix them.

### US-09: Apply for annual leave

**As a** staff member or the Approver, **I want** to apply for annual leave in advance, **so that** the company can plan around my absence.

*Source: Full Spec §4, rule (a). Tickets: #10, #11, #27, #71, #75.*

Annual leave must start at least one day after the day of application.

| Today | Start date | Result |
| --- | --- | --- |
| 2 Nov | 3 Nov (tomorrow) | Accepted |
| 2 Nov | 2 Nov (today) | Refused |
| 2 Nov | 30 Oct (past) | Refused |

1. Given Alice chooses Annual leave with valid dates, when she submits, then it is saved as Auto-approved if it meets the conditions in US-23, and as Pending otherwise.
2. Given each row of the table above, when Alice submits that start date, then the result is as shown.
3. Given Alice leaves the type, start date or end date empty, when she submits, then the application is refused and the missing field is identified.

### US-10: Apply for sick leave

**As a** staff member or the Approver, **I want** to apply for sick leave for recent or planned absence, **so that** an illness I have just had or a procedure I have booked is recorded.

*Source: Full Spec §4, rule (d), Follow-up 2. Tickets: #10, #11, #27.*

The 7-day limit applies only to the last day of the period. The first day may be further back, and future dates are allowed.

| Today | Sick leave period | Result | Why |
| --- | --- | --- | --- |
| 2 Nov | 25 to 26 Nov | Accepted | Future sick leave is allowed |
| 2 Nov | 2 Nov to 2 Nov | Accepted | Today is allowed |
| 2 Nov | 24 to 26 Oct | Accepted | The last day is exactly 7 days ago |
| 2 Nov | 24 to 25 Oct | Refused | The last day is 8 days ago |
| 2 Nov | 20 to 26 Oct, with a reason | Accepted | The first day is older than 7 days, but the last day is within the limit |

1. Given each row of the table above, when Alice submits that period, then the result is as shown, provided it breaks no other rule.
2. Given the sick leave is refused for the 7-day limit, then the error is on the end date.

### US-11: Count whole calendar days

**As a** staff member or the Approver, **I want** to see how many days my application will use, **so that** I know the cost before I submit.

*Source: Full Spec §4, Follow-up 1. Tickets: #10, #27.*

Leave comes in whole days, and every calendar day in the period counts, including weekends. An application stays within one calendar year.

| Period | Result |
| --- | --- |
| 5 Nov to 5 Nov | 1 day |
| Fri 6 Nov to Mon 9 Nov | 4 days, including the weekend |
| 30 Dec 2026 to 3 Jan 2027 | Refused, because it crosses into another year |
| 12 Nov to 10 Nov | Refused, because the end is before the start |

1. Given Alice has chosen both dates, then the form shows the day count before she submits, including both the first and last day.
2. Given each row of the table above, when Alice submits that period, then the result is as shown.
3. Given Alice is filling in the form, then there is no way to request part of a day.
4. Given an application is saved, then the day count in the history, the queue and the records equals the count shown on the form.

### US-12: Give a reason for long leave

**As** the Approver, **I want** a reason on any application longer than 4 days, **so that** I have enough context to decide on a long absence.

*Source: Full Spec §4, rule (e). Tickets: #10, #11, #27.*

| Length | Reason | Result |
| --- | --- | --- |
| 4 days | Empty | Accepted |
| 5 days | Empty | Refused |
| 5 days | Only spaces | Refused |
| 5 days | "Family trip." | Accepted |

1. Given each row of the table above, when Alice submits, then the result is as shown, for both Annual and Sick leave.
2. Given the dates make the period longer than 4 days, then the form shows that a reason is required before she submits.
3. Given the reason is refused, then the error is on the reason field.

### US-13: Prevent overlapping leave

**As a** staff member or the Approver, **I want** to be stopped from applying for days I have already requested, **so that** the same day is not held or taken twice.

*Source: Full Spec §4, rule (b), Follow-up 2. Tickets: #10, #11, #27, #70.*

Suppose Alice already has an application from 10 to 12 Nov.

| Status of the existing application | New application | Result |
| --- | --- | --- |
| Pending, Approved or Auto-approved | 11 Nov to 11 Nov (inside) | Refused |
| Pending, Approved or Auto-approved | 12 to 14 Nov (shares one day) | Refused |
| Pending, Approved or Auto-approved | 13 to 14 Nov (starts the next day) | Accepted |
| Rejected or Cancelled | 11 Nov to 11 Nov | Accepted |

1. Given each row of the table above, when Alice submits, then the result is as shown.
2. Given the existing application is Annual and the new one is Sick, or the other way round, then the overlap rule still applies.
3. Given Brian has leave on the same dates, then Alice's application is not refused because of it. Other people's approved leave only decides whether her application is approved automatically, as in US-23 and US-24.
4. Given either application is Special leave, then the overlap rule applies in the same way.

### US-14: Stay within my balance

**As** WorkSmartSE, **I want** applications that exceed the remaining balance to be refused, **so that** nobody can book more leave than they are entitled to.

*Source: Full Spec §2, §4, rule (c). Tickets: #10, #11, #27, #70, #73.*

Annual and Sick have separate yearly balances of 12 and 14 days. Each balance goes down by the days held by that type's Pending, Approved and Auto-approved applications. Special leave uses neither balance. The client confirmed that an application over the balance is refused, even if it could otherwise be approved automatically.

| Type | Days left | Days requested | Result |
| --- | --- | --- | --- |
| Annual | 2 | 2 | Accepted |
| Annual | 2 | 3 | Refused |
| Sick | 1 | 1 | Accepted |
| Sick | 1 | 2 | Refused |

1. Given each row of the table above, when Alice submits, then the result is as shown.
2. Given two requests arrive at almost the same moment and together exceed the balance, then at most the ones that fit are accepted and the balance never goes below zero.
3. Given Alice has used all 12 annual days this year, when she applies for leave in a later year, then that year's own balance applies. **[Proposed: P1]**

### US-15: See the result after submitting

**As a** staff member or the Approver, **I want** my balance and history to change as soon as I submit, **so that** I can trust what the system shows.

*Source: Full Spec §4, "After an application is submitted" (a). Tickets: #11, #24, #25, #27, #71, #74, #75.*

1. Given Alice has 7 annual days left, when she submits a valid 3-day annual application, then she sees a confirmation and the application is Pending.
2. Given that submission, when she views her dashboard, then her remaining balance is 4, without a manual page reload.
3. Given that submission, when she views her history, then the new application is listed as Pending.
4. Given that submission, when Kevin views his queue, then the application is there and his waiting number has gone up by one.
5. Given the connection fails while she is submitting, then the system does not submit it again by itself, and it checks whether the application was saved before offering another attempt.
6. Given the application is approved automatically, then the confirmation and history show Auto-approved, not Approved. Its Annual days leave the balance as usual, and Kevin's queue and waiting number do not change.
7. Given the application is Special leave, then the annual balance and sick days taken do not change, whether it is Auto-approved or Pending.
8. Given the connection fails after an application was approved automatically, then the status check finds the saved application and does not offer to submit it again.

---

## 5. Changing your mind

Plans change. Until Kevin decides, Alice can still fix or withdraw her application. After he approves, she can only withdraw it, and only until the day before it starts. Every path that frees days returns them to the balance exactly once.

### US-16: Edit a pending application

**As a** staff member or the Approver, **I want** to edit my application while it is still Pending, **so that** I can correct it without starting over.

*Source: Full Spec §4, "After an application is submitted" (b). Tickets: #13, #25, #28, #71, #72, #75.*

1. Given Alice has a Pending application, when she opens it for editing, then the form shows its current type, dates and reason.
2. Given she changes it, when she saves valid details, then it shows the new details everywhere. The whole application is checked again, including the automatic approval conditions in US-23 and US-24, so it is saved as Auto-approved or stays Pending.
3. Given the rules in US-09 to US-14, when she saves an edit that breaks any of them, then the edit is refused with the same error as a new application, and the stored application does not change.
4. Given her application covers 10 to 12 Nov, when she changes it to 11 to 13 Nov, then its old dates do not count as an overlap against itself.
5. Given she has 1 annual day left and a 3-day Pending annual application, when she extends it to 4 days, then it is accepted, because her own 3 held days are released while the edit is checked. Her balance becomes 0.
6. Given she shortens a 3-day application to 1 day, then her balance goes up by 2.
7. Given she changes an application from Annual to Sick, then the days return to the annual balance and are held from the sick balance.
8. Given Kevin decided the application while she was editing, when she saves, then the edit is refused and she is told it has changed.
9. Given an application is Approved, Auto-approved, Rejected or Cancelled, then she cannot edit it.
10. Given the application belongs to someone else, then nobody can edit it, including Kevin.
11. Given she changes Annual or Sick leave to Special, then the held days return to that balance and a reason becomes required. Given she changes Special leave to Annual or Sick, then the days must fit that balance and are held from it.
12. Given her edit is approved automatically, then the application leaves Kevin's queue, his waiting number goes down by one, and her history shows Auto-approved with no edit action. If the reply is lost, the status check finds the saved result.

### US-17: Cancel a pending application

**As a** staff member or the Approver, **I want** to cancel my Pending application, **so that** the days go back to my balance when I no longer need them.

*Source: Full Spec §4, "After an application is submitted" (b). Tickets: #13, #25, #28.*

1. Given Alice has a Pending 3-day annual application and 4 days left, when she cancels it, then its status is Cancelled and her balance is 7.
2. Given she cancels it, then it leaves Kevin's queue and his waiting number goes down by one.
3. Given the dates have already passed, as with backdated Pending sick leave, then she can still cancel it.
4. Given she cancels it, then the application stays in her history as Cancelled. **[Proposed: P3]**
5. Given Kevin decided the application while her screen was open, when she cancels, then the system refuses if the leave can no longer be cancelled, tells her it has changed, and returns no days.
6. Given the application belongs to someone else, then nobody can cancel it, including Kevin.

### US-18: Cancel approved future leave

**As a** staff member or the Approver, **I want** to cancel approved leave that has not started yet, **so that** I get the days back if my plans change.

*Source: Full Spec §4, "After an application is submitted" (c). Tickets: #14, #25, #28, #72, #74, #75.*

| Today | Approved or Auto-approved leave starts | Can be cancelled |
| --- | --- | --- |
| 2 Nov | 3 Nov (tomorrow) | Yes, today is the last chance |
| 2 Nov | 2 Nov (today) | No |
| 2 Nov | 1 Nov (already started) | No |

1. Given each row of the table above, then the cancel action is offered and accepted only where the table says so.
2. Given Alice cancels 2 approved annual days, then the status is Cancelled and her annual balance goes up by 2.
3. Given she has already cancelled, when she tries again, then it is refused and her balance does not go up a second time.
4. Given Kevin views the leave records for those dates afterwards, then the application shows as Cancelled.
5. Given leave is Rejected or already Cancelled, then it cannot be cancelled.
6. Given Alice's leave is Auto-approved, then the same dates apply, and cancelling Annual leave returns its days once. Cancelling Special leave changes neither balance.

---

## 6. Making the decision

Kevin's queue replaces the messages he used to chase. It shows everything waiting, earliest start first, with enough information to decide on the spot.

### US-19: Review pending applications

**As** the Approver, **I want** to see all pending applications sorted by start date, **so that** I deal with the most urgent ones first and miss nothing.

*Source: Full Spec §5. Tickets: #15, #30, #73, #76.*

1. Given applications are Pending for 24 Oct, 5 Nov, 10 Nov and 16 Nov, when Kevin opens the queue, then they appear in that order, whichever was submitted first.
2. Given an application is in the queue, then Kevin sees the applicant's name, staff ID and department, plus the type, dates, number of days and reason.
3. Given applications are Approved, Auto-approved, Rejected or Cancelled, then they do not appear in the queue. Pending Special applications do appear.
4. Given the queue is empty, then it says nothing is waiting.
5. Given Alice is a Staff user, then she cannot open the queue or see its data.

### US-20: Approve or reject an application

**As** the Approver, **I want** to approve or reject each application and add a comment when useful, **so that** the applicant knows the outcome and the balance stays correct.

*Source: Full Spec §5. Tickets: #15, #30, #73, #76.*

Comments are optional up to 4 days and required above that, for approvals and rejections alike.

| Length | Comment | Approve or reject |
| --- | --- | --- |
| 4 days | Empty | Accepted |
| 5 days | Empty | Refused |
| 5 days | Only spaces | Refused |
| 5 days | "Coverage is unavailable." | Accepted |

1. Given each row of the table above, when Kevin approves or rejects, then the result is as shown, and a refusal puts the error on the comment field.
2. Given Kevin approves an application, then its status is Approved and the applicant's balance does not change, because the days were already held.
3. Given Kevin rejects a 3-day annual application, then its status is Rejected and the applicant's balance goes up by 3.
4. Given a decision is saved, then the application leaves the queue, the waiting number goes down by one, and the applicant can see the status and comment.
5. Given another screen has already decided the application, or the applicant has cancelled it, when Kevin decides, then the decision is refused, nothing changes, and the queue refreshes.
6. Given the application is backdated sick leave, when Kevin decides it after the 7-day limit has passed, then the decision is still accepted, because the date rules apply at submission and editing only.
7. Given Kevin is typing a comment on one application and decides another, then the comment he is typing is not lost.
8. Given the applicant edited the application after Kevin opened the queue, when he decides on the old details, then the decision is refused, nothing changes, and the queue shows the latest details so he can decide again.
9. Given a Pending Special application, then Kevin approves or rejects it with the same comment rule, and neither decision changes the annual balance or sick days taken. Backdated Special leave can still be decided after its dates pass.

### US-21: Decide my own leave

**As** the Approver, **I want** to apply for leave and decide it in the same way as everyone else's, **so that** I am not locked out of the system's leave process, as I am the only Approver.

*Source: Follow-up 3. Tickets: #11, #15, #30.*

1. Given Kevin submits an application, then all the rules in US-09 to US-14 apply to him as to anyone else.
2. Given his application is Pending, when he opens the queue, then it appears in start-date order and is marked as his own.
3. Given it is in the queue, when he approves or rejects it, then the same comment rule and balance effects apply as in US-20.
4. Given his application is Pending, Approved or Auto-approved, then he can edit and cancel it under the same rules as Alice in US-16 to US-18.
5. Given Kevin applies for Annual or Special leave, then the automatic approval rules in US-23 and US-24 apply to him too, and his approved leave counts toward the limit for everyone else.

---

## 7. Looking up a date

Who is off next Tuesday? That used to mean opening the spreadsheet. Now Kevin opens the page on today and moves to the date he needs.

### US-22: View leave records for a date

**As** the Approver, **I want** to choose a date and see the leave records of all staff covering it, **so that** I can plan around absences and answer questions about that day.

*Source: Full Spec §6. Tickets: #18, #31, #73, #74, #76.*

Suppose the system holds these applications:

| Person | Period | Status |
| --- | --- | --- |
| Alice | 10 to 12 Nov | Pending |
| Alice | 10 to 11 Nov | Cancelled |
| Chloe | 10 to 11 Nov | Approved |
| Brian | 16 to 20 Nov | Pending |

| Date chosen | Records shown |
| --- | --- |
| 10 Nov (first day of three applications) | Alice's two and Chloe's |
| 12 Nov (last day of one application) | Alice's Pending one |
| 13 Nov (nothing covers it) | None, with a message saying so |

1. Given each row of the second table, when Kevin views that date, then the records shown are those listed.
2. Given a record is listed, then Kevin sees the person's name, staff ID and department, plus the leave type, period, number of days and status.
3. Given applications of any status cover the date, then all of them are listed with their status, including Rejected and Cancelled. **[Proposed: P4]**
4. Given Kevin has his own leave on that date, then it is included.
5. Given an application was submitted on that date but its leave is on other dates, then it is not listed. The date refers to the leave, not the submission.
6. Given Kevin chooses a past date, a future date or a date in another year, then the search works the same way.
7. Given Kevin opens the page, then it shows today's records and how many people are away on each day of this week, and he can move to any other date.
8. Given Alice is a Staff user, then she cannot open this page or see other people's records.
9. Given a record on that date is Special or Auto-approved, then it is listed with that type and status. The number of people away counts everyone with Approved or Auto-approved leave that day, each person once.
10. Given a listed record is another person's Auto-approved leave that has not started, then Kevin can cancel it from this page, as in US-25.

---

## 8. Requirement changes

### US-23: Automatically approve short annual leave

**As a** staff member or the Approver, **I want** short Annual leave to be approved as soon as I submit it when few people are away, **so that** I do not wait for a manual decision.

*Source: Requirement Change Memo v1, Issue 1, and client answers 1 to 3. Tickets: #70, #71, #73, #74, #75.*

The test is made for each requested day. Count the other people who already have Approved or Auto-approved leave of any type on that day, including Kevin. Pending, Rejected and Cancelled leave do not count. Suppose Alice has enough balance and applies for Annual leave:

| Alice applies for | Other people already away | Result |
| --- | --- | --- |
| 1 day, 7 Dec | Nobody | Auto-approved |
| 2 days, 7 to 8 Dec | Brian on 7 Dec, Chloe on 8 Dec | Auto-approved, because each day has one person away |
| 1 day, 7 Dec | Brian and Chloe | Pending |
| 3 days, 7 to 9 Dec | Nobody | Pending, because it is longer than 2 days |
| Sick leave, 1 day, 7 Dec | Nobody | Pending, because Sick leave is never automatic |

1. Given each row of the table above, when Alice submits, then the result is as shown. A Pending result is not a refusal: the application waits for Kevin as before.
2. Given an application is Auto-approved, then it shows as Auto-approved, not Approved, everywhere it appears.
3. Given Brian's leave on 7 Dec is Pending, Rejected or Cancelled, then it does not count as away.
4. Given an application breaks a rule in US-09 to US-14, such as the balance, then it is refused before the automatic test is made.
5. Given Kevin is away on 7 Dec, when Brian and Chloe both apply for 7 Dec at the same moment, then only one of them is Auto-approved and the other is Pending.
6. Given Kevin approved applications before this version was installed, then upgrading leaves them Approved. Old applications are never decided again.

### US-24: Apply for Special leave

**As a** staff member or the Approver, **I want** to request Special leave with a reason, **so that** occasions such as a birthday, a wedding or a new baby are recorded without using my annual or sick balance.

*Source: Requirement Change Memo v1, Issue 2, and client answers 4 and 5. Tickets: #70, #71, #73, #75.*

Special leave always needs a reason. A one-day request near the person's birthday, made at least a day ahead, is approved automatically when at most one other person is away that day, counted as in US-23. Everything else waits for Kevin. Alice's birthday is 14 March, so her birthday window is 7 to 21 March. Today is 2 November 2026, and nobody else is away on the dates below.

| Alice applies for, with a reason | Result | Why |
| --- | --- | --- |
| 12 Mar 2027 | Auto-approved | Two days before her birthday |
| 7 Mar 2027 | Auto-approved | 7 days before is inside the window |
| 6 Mar 2027 | Pending | 8 days before is outside the window |
| 21 Mar 2027 | Auto-approved | 7 days after is inside the window |
| 22 Mar 2027 | Pending | 8 days after is outside the window |
| 12 to 13 Mar 2027 | Pending | Longer than 1 day |
| 26 Oct 2026 | Pending | Backdated, and the last day is exactly 7 days ago |
| 25 Oct 2026 | Refused | The last day is 8 days ago |

1. Given Alice leaves the reason empty or types only spaces, then Special leave is refused, even for one day, and the error is on the reason field.
2. Given each row of the table above, when Alice submits, then the result is as shown, provided no other rule is broken.
3. Given today is 13 March 2027, when Alice applies for 13 March, then it is Pending, because it was not made at least a day ahead.
4. Given two other people already have approved leave on 12 March, then her 12 March request is Pending.
5. Given Special leave is submitted, edited, approved, rejected or cancelled, then her annual balance and sick days taken do not change. Having no annual days left does not stop her applying for Special leave.
6. Given her reason is a wedding rather than a birthday, then the same conditions apply. The reason text never changes the result.
7. Given someone was born on 29 February, then in years without that date the team treats their birthday as 28 February; the client allowed either 28 February or 1 March. Leave cannot cross into another year, as in US-11.
8. Given Special leave appears on the dashboard, in the history, in the queue or in the records for a date, then it is labelled Special and no Special balance is shown.

### US-25: Cancel auto-approved leave as the Approver

**As** the Approver, **I want** to cancel another person's auto-approved leave before it starts, **so that** I can still withdraw leave that was approved without me.

*Source: Requirement Change Memo v1, Issue 1, and client answer 6. Tickets: #72, #73, #76.*

1. Given Brian has Auto-approved leave that starts tomorrow or later, when Kevin finds it in the leave records and confirms, then it becomes Cancelled and Brian gets his annual days back once.
2. Given the leave starts today or has already started, then Kevin cannot cancel it and nothing changes.
3. Given Brian's leave is Pending, or Approved by Kevin, then Kevin cannot cancel it. Only Brian can.
4. Given Alice, a Staff user, tries to cancel Brian's leave by calling the server directly, then it is refused.
5. Given Brian and Kevin cancel the same leave at the same moment, then one cancellation succeeds and Brian gets his days back only once.
6. Given the leave is Auto-approved Special leave, then the same rules apply and no balance changes.
7. Given the connection fails while Kevin is cancelling, then the page checks the latest state of the leave before letting him try again.

---

## Open interpretations

The Full Specification leaves these points open. The team has chosen a working answer so the product behaves consistently, but they are not client decisions. Each one stays open until the client confirms it, and this document changes if the client decides otherwise.

The client's answers of 16 November 2026, recorded in the [Full Spec](Agents/docs/full_spec.md#v11-client-clarification), do not settle P1 to P4, so the team's answers below still apply.

| ID | Question | Current team interpretation | Stories |
| --- | --- | --- | --- |
| P1 | Which years can leave be requested for? | Any single calendar year that passes the date rules. Days count against that year's quota, so 2027 leave does not reduce the 2026 balance. | US-06, US-14 |
| P2 | What counts as "sick days taken this year"? | Approved sick days in the current year that have already happened, up to and including today. Pending, Rejected, Cancelled and future days do not count. | US-06 |
| P3 | Does the leave history include Cancelled applications and other years? | Yes. The history shows every status and year. | US-07, US-17 |
| P4 | Which statuses appear in the leave records for a date? | Every status, so the page is a full record and not an attendance list. | US-22 |

## Outside this release

The client did not request these, so no story covers them: half days, attachments, public holidays, carry-over between years, email or other notifications, account deletion, more than one Approver, staff editing their own profile, staff changing their own password, and a forgotten-password flow.

## Requirements coverage

Every requirement in the G03 Full Specification and follow-up clarifications maps to at least one story.

| Source | Requirement | Stories |
| --- | --- | --- |
| §1 | Sign in with company email and password | US-01 |
| §1 | Staff and Approver roles | US-01, US-02 |
| §1 | Only the Approver creates accounts, with an initial password | US-03 |
| §1 | One account per email | US-03, US-04 |
| §1 | The Approver can edit accounts | US-04 |
| §2 | Email, birthday, name, staff ID, department, year joined | US-03, US-05 |
| §2 | 12 annual and 14 sick days per calendar year, visible on the profile | US-05, US-14 |
| §3 | Annual leave quota and remaining balance on the dashboard | US-06 |
| §3 | Sick days taken this year | US-06 |
| §3 | Leave history and status | US-07 |
| §3 | The Approver also sees the number waiting for approval | US-08 |
| §4 | Annual and Sick types | US-09, US-10 |
| §4 | Full days only, all calendar days counted | US-11 |
| §4 | Type, start date, end date, optional reason | US-09, US-12 |
| §4 (a) | Annual leave at least 1 day in advance | US-09 |
| §4 (b) | No overlap with own pending or approved leave | US-13 |
| §4 (c) | Cannot exceed the remaining balance | US-14 |
| §4 (d) | Sick leave backdated up to 7 days | US-10 |
| §4 (e) | Reason required above 4 days | US-12 |
| §4 after (a) | Balance updated after submission | US-15 |
| §4 after (b) | Edit a pending application under the same rules | US-16 |
| §4 after (b) | Cancel a pending application, balance restored | US-17 |
| §4 after (c) | Cancel approved future leave until the day before it starts, balance restored | US-18 |
| §5 | Review all pending applications sorted by start date | US-19 |
| §5 | Approve or reject with an optional comment | US-20 |
| §5 | Comment required above 4 days | US-20 |
| §5 | Balance restored on rejection | US-20 |
| §6 | Choose a date and view all staff records for that leave date | US-22 |
| Follow-up 1 | Applications cannot span calendar years | US-11 |
| Follow-up 2 | Future sick leave allowed | US-10 |
| Follow-up 2 | The 7-day rule applies only to the last date, and overlap still applies | US-10, US-13 |
| Follow-up 3 | The Approver may submit and approve their own leave | US-21 |
| Follow-up 3 | Exactly one Approver account | US-02 |
| Follow-up 4(a) | One Approver seeded at deployment | US-02 |
| Follow-up 4(b) | Initial password method left to the team | US-03 |
| Follow-up 4(c) | The Approver can edit all account details | US-04 |
| Follow-up 4(d) | All account fields are mandatory | US-03, US-04 |
| Change Memo Issue 1 | Short Annual auto-approval and fallback; Sick never auto-approved | US-09, US-23 |
| Change Memo Issue 1 | Distinct Auto-approved state, correct reservation and visibility | US-14, US-15, US-19, US-22, US-23 |
| Change Memo Issue 1 | Applicant cancellation of auto-approved future leave | US-18 |
| Change Memo Issue 1 | Approver cancellation before auto-approved leave starts | US-25 |
| Change Memo Issue 2 | Special type, no Annual/Sick charge, required reason and end-date backdating | US-16, US-20, US-24 |
| Change Memo Issue 2 | One-day birthday-window automatic approval and manual fallback | US-24 |
| Client reply 1-6 | Daily counts, rejected over-quota requests, edit automation, birthday convention, occasion-independent Special and common cancellation rules | US-14, US-16, US-18, US-23, US-24, US-25 |
