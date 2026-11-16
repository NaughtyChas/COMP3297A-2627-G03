This file retains the original G03 specification, the client's follow-up, and
the later v1.1 change memo. Read them in that order. The later memo overrides
the earlier text only on the points it changes. Other requirements remain.

The [client clarification](#v11-client-clarification) resolves the new workflow questions. Team conventions are labelled separately.

# COMP3297A Software Engineering — 2026-27 Group Project

## LeaveFlowSE — Full Specification for G03

1.  Sign-in (email + password).

    Staff sign in with their company email and a password.
    Roles: Staff and Approver.
    Accounts are created only by the Approver, through your web application with an initial password; one account per email.
    The Approver can edit the accounts (if needed)

2.  Personal information.

    Email, birthday, name, staff ID, department, year joined.
    Each staff member is entitled to 12 days of annual leave and 14 days of sick leave per calendar year. These quotas are visible on the profile.

3.  Dashboard.

    Upon login, staff can view: annual leave quota, remaining annual leave balance, sick days taken this year, leave history and the corresponding status.
    The approver can view the number of applications waiting for approval additionally.

4.  Leave application.

    Types: Annual / Sick.

    Full-day units only. All calendar days within the leave period are counted.

    Fields: type, start date, end date, reason (optional).

    Rules to be checked before an application can be submitted:

         (a) annual leave must be applied at least 1 day in advance;

         (b) an application cannot overlap the applicant’s own pending or approved leave;

         (c) an application cannot exceed the remaining balance;

         (d) sick leave (last date of the sick leave period) may be backdated up to 7 days;

         (e) a reason is provided when the application is longer than the long-leave threshold of 4 days.

    After an application is submitted:

        (a) the leave balance is updated;

        (b) a pending application can be edited (same set of rules applied) or cancelled by the applicant (balance restored);

        (c) an approved future leave can be cancelled up to the day before it starts (the balance is restored).

5.  Approval.

    The approver can review all pending applications, sorted by start date, and approve or reject, with an optional comment. Applications longer than 4 days require an approver comment.

    The leave balance is restored upon rejection.

6.  Leave records.

    The approver can select a particular date and view all the leave application records of all staff for that specific leave date.


---

## Follow-up Specs:

Dear Team G03,

Thank you for your email and for checking these details in advance. Please see our clarifications below.

1. Cross-year leave
For the next release, please assume a single‑year setup. Leave applications that span multiple calendar years (e.g. 30 Dec–3 Jan) do not need to be supported.

2. Sick leave dates
Future sick leave is allowed (e.g. planned medical procedures). For backdated sick leave, the 7‑day rule applies only to the last date of the sick leave period. The start date may be earlier than 7 days ago, as long as the last date is within 7 days of the submission date and there is no overlap with existing leave.

3. Approver’s own leave / number of Approvers
The designated Approver may submit and approve their own leave. There will be exactly one Approver account in the system.

4. Account setup and management
(a) Please seed a single Approver account when the system is deployed.
(b) For the next release, we have no strict preference on how the initial password for staff accounts is set.
(c) The Approver can edit all account details.
(d) All fields are mandatory.


Regards,
Kevin
WorkSmartSE

Last modified: Monday, 21 October 2026, 17:10 PM

---

## v1.1 requirement changes

Source: [official Requirement Change Memo, v1](sources/05-project-requirement-change-memo-v1.pdf),
provided after Client Meeting #2. The rules below transcribe its two issues.
The memo does not establish a new quota, occasion whitelist, attachment,
notification or reporting feature for Special leave.

### Issue 1: Auto-approval rules for short annual leave

LeaveFlowSE automatically approves eligible annual-leave applications to reduce
approver workload. Applications that are not eligible remain subject to manual
approval.

An annual-leave application is auto-approved when all of the following
conditions are true at submission:

- The requested duration is no more than 2 full days.
- The applicant has sufficient remaining annual-leave balance.
- No more than 1 other staff member has approved leave that overlaps any
  requested leave day.

Applications that do not satisfy all auto-approval conditions follow the normal
manual approval flow. Sick leave is never auto-approved.

An auto-approved leave application is recorded with the status "auto-approved",
not "approved".

The applicant may cancel auto-approved future leave under the same rules that
apply to other approved future leave. An approver may cancel an auto-approved
leave application before the leave starts.

### Issue 2: Introduction of special leave

LeaveFlowSE supports Special leave. Special leave does not reduce a staff
member's annual-leave or sick-leave quota and may be used for eligible special
occasions, such as birthday, maternity, or marriage.

- Special leave may be submitted retroactively only if the requested end date
  falls within the 7 calendar days immediately before submission.
- A reason is required for every Special leave application.

A Special leave application is auto-approved when all of the following
conditions are true:

- The requested duration is 1 full day.
- The requested leave day is within 7 calendar days before or after the staff
  member's birthday.
- The application is submitted at least 1 calendar day before the requested
  leave day.
- No more than 1 other staff member has approved leave that overlaps the
  requested leave day.

Applications that do not satisfy all auto-approval conditions shall follow the
normal manual approval flow.

### v1.1 client clarification

Source: Kevin, WorkSmartSE, email reply supplied by the PM on 16 November 2026.
The email's send date was not supplied. The numbered answers below correspond
to the team's questions about overlap counting, insufficient Annual balance,
Pending edits, birthday boundaries, occasion-based eligibility and Special
cancellation, respectively.

> Dear Group G03,
>
> 1. Count per day for all types of leave and all staff, including Approvers.
> 2. Refused at submission.
> 3. Edits must be validated and can be auto-approved upon saving.
> 4. (a) The window is from 7 days before to 7 days after.
>    (b) Cross-year leave will not need to be handled by the system.
>    (c) Either Feb 28 or Mar 1
> 5. Auto-approval for Special leave is based solely on the listed conditions, not the specific occasion.
> 6. Cancellation of all types of leave should be handled in the same way.
>
> Regards,
> Kevin
> WorkSmartSE

### v1.1 implementation baseline

- Check each requested day separately. Count distinct other employees with
  approved overlapping leave of any type, including the Approver. A different
  colleague on each of two days is permitted if each day's count is at most one.
- Reject insufficient Annual balance before saving, including Pending edits.
- Validate the complete edited application, excluding its old reservation and
  dates, then apply the same automatic decision used by creation. Eligible edits
  become Auto-approved; other valid edits stay Pending. Persist this atomically.
- The birthday window includes the birthday and seven days on either side.
  Team convention: use 28 February for a 29 February birthday in non-leap years;
  the client expressly permits either 28 February or 1 March.
- Cross-year leave remains outside scope. Do not add cross-year periods or
  promise cross-year birthday-window handling as a required feature. The reply
  reiterates the scope exclusion rather than specifying window wraparound.
- Special automation depends only on the listed conditions. No occasion field,
  reason classifier or birthday-only restriction is required.
- Apply the same cancellation rules across Annual, Sick and Special: owners can
  cancel Pending leave and future Approved/Auto-approved leave; the Approver
  can cancel another employee's future Auto-approved leave. This does not grant
  cancellation of another employee's Pending or manually Approved leave.

Team interpretation retained for consistency: both Approved and Auto-approved
records count as approved absences and block personal overlaps. The reply
explicitly confirms all types and staff, but does not separately repeat the
status names. Pending, Rejected and Cancelled do not count towards the automatic
approved-absence limit. No later background reassessment is requested.

Original P1-P4 remain documented working interpretations in the user stories;
this email does not explicitly answer them. They do not block the new release
preparation. Preserve the existing behavior unless the client changes it.
