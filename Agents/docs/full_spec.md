Following is the original spec from the client.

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
