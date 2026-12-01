# Funda After-School Programme

## Website Requirements and Project Specification

**Document type:** Initial product requirements\
**Project:** Funda After-School Programme Website\
**Status:** Draft for review

------------------------------------------------------------------------

## 1. Project overview

Funda is an after-school programme that helps learners improve their
academic performance through subject upgrading and after-school academic
support.

The website will allow learners (or their parents/guardians) to create
an account, register for a programme, view payment instructions,
transfer the required fees to Funda's bank account, and upload proof of
payment.

Funda administrators will manage programme offerings, review
registrations, verify payment proofs, and communicate registration and
payment statuses.

The website must make the registration and payment process
straightforward, accessible, and secure.

## 2. Project objectives

1.  Provide a clear online registration process for learners.
2.  Allow learners to choose between the **Subject Upgrading Programme**
    and the **After-School Programme**.
3.  Collect the information needed to enrol and contact learners or
    their parents/guardians.
4.  Display Funda's approved bank payment details and payment
    instructions.
5.  Allow users to upload proof of payment after making a bank transfer.
6.  Allow administrators to review registrations and approve or reject
    submitted proof of payment.
7.  Allow learners to sign in and track their registration and payment
    status.

## 3. User roles

  -----------------------------------------------------------------------
  Role                                Responsibilities
  ----------------------------------- -----------------------------------
  Learner / Parent or Guardian        Create an account, register a
                                      learner, select a programme, view
                                      payment instructions, upload proof
                                      of payment, and track status.

  Administrator                       Manage programmes and bank details,
                                      view registrations, verify payment
                                      proofs, update statuses, and manage
                                      user accounts.
  -----------------------------------------------------------------------

A parent or guardian may complete the registration on behalf of a
learner. The registration form should therefore capture both learner
details and parent/guardian contact details where applicable.

## 4. Programmes offered

The registration page must allow the user to select one of the available
programmes.

### 4.1 Subject Upgrading Programme

For learners who want to improve their results in selected subjects.

Suggested information to collect: - Current grade. - School name. -
Subjects the learner wants to upgrade. - Current or previous results, if
required by Funda. - Academic year or intake.

### 4.2 After-School Programme

For learners who need ongoing academic support after normal school
hours.

Suggested information to collect: - Current grade. - School name. -
Subjects or learning areas where support is needed. - Preferred
attendance days or session, if Funda offers choices. - Academic year or
intake.

Administrators must be able to configure programme descriptions,
available grades, subjects, fees, and intake periods. Do not hard-code
fees or programme availability into the website.

## 5. Website pages and functionality

### 5.1 Home page

The home page should: - Introduce Funda and explain its purpose. -
Explain the difference between the Subject Upgrading and After-School
programmes. - Display the benefits of joining. - Show contact
information and relevant announcements. - Provide clear **Register** and
**Log in** actions.

### 5.2 Registration page

The registration page must allow a new user to create an account and
register a learner.

**Account details** - Parent/guardian or responsible person's full name,
where applicable. - Email address. - Mobile number. - Password. -
Confirm password.

**Learner details** - Learner's full name. - Date of birth, if needed. -
Grade. - School name. - Programme selected. - Subjects selected or
subjects requiring support. - Academic year or intake.

**Additional information** - Parent/guardian relationship to learner. -
Emergency contact, if required. - Relevant notes, optional.

The form should: - Clearly identify required and optional fields. -
Validate email addresses and phone numbers. - Check that passwords meet
the password policy. - Require acceptance of the privacy notice and
programme terms. - Show helpful validation messages. - Avoid collecting
information that Funda does not need.

After successful registration: 1. Create the user's account securely. 2.
Save the learner's registration. 3. Generate a unique registration
reference. 4. Display the next steps for payment. 5. Allow the user to
access the registration from their dashboard.

If one parent/guardian may register more than one learner, the system
should support multiple learner profiles under one account.

### 5.3 Log-in page

Registered users must be able to sign in using their email address and
password.

The log-in page should include: - Email address. - Password. - Show/hide
password control. - **Forgot password?** link. - Log-in button. - Link
to the registration page.

After successful authentication, redirect the user to their dashboard.

The system must protect accounts against common authentication risks,
use secure password hashing, and provide a password-reset process.

### 5.4 Learner / parent dashboard

The dashboard should show: - Learner name and registration reference. -
Selected programme. - Grade and selected subjects. - Registration
status. - Amount payable, as configured by Funda. - Payment status. -
Proof-of-payment submission status. - Administrator feedback or
instructions. - Relevant programme announcements.

Suggested registration statuses: - `DRAFT` - `SUBMITTED` -
`UNDER_REVIEW` - `ACCEPTED` - `DECLINED` - `CANCELLED`

Suggested payment statuses: - `NOT_PAID` - `PROOF_SUBMITTED` -
`UNDER_VERIFICATION` - `PAYMENT_CONFIRMED` - `PROOF_REJECTED`

The dashboard must explain what action the user needs to take next.

## 6. Bank transfer and proof-of-payment process

Funda will provide its official bank details. These details must be
configurable by an authorised administrator and must not be invented or
hard-coded as example banking information.

### 6.1 Payment instructions page

After registering for a programme, the user should see: - Funda's bank
name. - Account holder name. - Account number. - Account type. - Branch
code, if applicable. - Payment reference instructions. - Amount
payable. - Payment deadline, if applicable. - A reminder to use the
correct registration reference as the payment reference.

Only display bank details supplied and verified by Funda.

### 6.2 Payment process

1.  The user reviews the amount and Funda's bank details.
2.  The user makes a bank transfer using their banking application or
    bank branch.
3.  The user returns to the Funda website.
4.  The user opens the relevant learner registration.
5.  The user uploads proof of payment.
6.  The system records the submission date, file, registration
    reference, and payment status.
7.  An administrator reviews the proof against the bank account.
8.  The administrator confirms the payment or rejects the proof with a
    reason.
9.  The user sees the updated payment status on their dashboard.

**Important:** Uploading a proof of payment does not mean that payment
has been received or verified. The payment must remain pending until an
authorised administrator confirms it.

### 6.3 Proof-of-payment upload

The upload form should collect: - Registration reference (pre-filled
where possible). - Amount transferred. - Date of transfer. - Payer
name. - Proof-of-payment file.

Suggested supported formats: - PDF - JPG / JPEG - PNG

The application should: - Enforce a configurable file-size limit. -
Validate file type using file content as well as the extension. - Rename
files safely and store them outside the public web directory or in
private object storage. - Prevent uploaded files from being executed. -
Restrict access to the learner/parent associated with the registration
and authorised administrators. - Display upload success or failure
clearly. - Allow a new proof to be uploaded if the previous proof is
rejected.

Do not expose proof-of-payment files through public URLs.

### 6.4 Payment verification by administrator

The administrator dashboard should list submitted proofs with: - Learner
name. - Registration reference. - Programme. - Amount claimed. -
Transfer date. - Submission date. - Proof-of-payment document. - Current
payment status.

Administrator actions: - **Confirm payment:** mark the payment as
`PAYMENT_CONFIRMED`. - **Reject proof:** mark it as `PROOF_REJECTED` and
provide a reason. - **Request another proof:** ask the user to upload a
clearer or corrected document.

The system should record who reviewed the proof, when the decision was
made, and any reason or note. Administrators must verify that funds have
actually cleared in Funda's bank account before confirming payment; a
receipt image alone is not conclusive evidence.

## 7. Administrator dashboard

The administrator area should be protected by role-based access control.

Administrators should be able to: - View and search user accounts and
learner registrations. - View registrations by programme, grade, intake,
and status. - Create, update, activate, or deactivate programme
offerings. - Configure programme fees and payment deadlines. - Configure
and update official bank details. - Review uploaded proof-of-payment
documents. - Confirm or reject payment submissions. - Provide feedback
to learners or parents/guardians. - Update registration statuses. - View
an audit history of important actions. - Export registration and payment
reports where appropriate.

Changes to bank details should be restricted to authorised
administrators and recorded in an audit log. Consider requiring a second
authorised person to review bank-detail changes before they become
visible to users.

## 8. Notifications

The system should provide clear status updates. Notifications may be
displayed in the dashboard and, if configured, sent by email or SMS.

Suggested notifications: - Account successfully created. - Learner
registration submitted. - Payment instructions available. - Proof of
payment received. - Payment confirmed. - Proof of payment rejected,
including the reason. - Registration accepted or declined. - Important
programme announcements.

Notifications must not include passwords, full bank account credentials
beyond what is necessary, or publicly accessible links to private
documents.

## 9. Suggested end-to-end user journey

1.  Visitor opens the Funda website.
2.  Visitor reads about the programmes.
3.  Visitor selects **Register**.
4.  Parent/guardian or learner creates an account.
5.  User completes learner and programme details.
6.  System creates a registration reference.
7.  User sees the applicable fee and official bank transfer
    instructions.
8.  User transfers the money to Funda's bank account.
9.  User logs in and uploads proof of payment.
10. Administrator reviews the proof and checks the bank account.
11. Administrator confirms or rejects the proof.
12. User sees the payment decision and registration progress on the
    dashboard.
13. Funda communicates the final enrolment details and programme
    schedule.

## 10. Suggested application navigation

### Public navigation

-   Home
-   About Funda
-   Programmes
-   Contact
-   Register
-   Log in

### Learner / parent navigation

-   Dashboard
-   My Learners
-   My Registrations
-   Payment Instructions
-   Upload Proof of Payment
-   Payment History
-   Announcements
-   My Account
-   Log out

### Administrator navigation

-   Overview
-   Users
-   Learners
-   Registrations
-   Programmes
-   Payment Verification
-   Bank Details
-   Reports
-   Audit Log
-   Settings
-   Log out

## 11. Core data entities

The application will likely need the following data entities:

  -----------------------------------------------------------------------
  Entity                              Purpose
  ----------------------------------- -----------------------------------
  `User`                              Login identity, contact details,
                                      and account status.

  `Learner`                           Learner's personal and school
                                      information.

  `Programme`                         Programme name, description, fees,
                                      grades, subjects, and availability.

  `Registration`                      Links a learner to a selected
                                      programme and intake.

  `Payment`                           Amount due, amount claimed, payment
                                      reference, transfer date, and
                                      status.

  `PaymentProof`                      Private file reference, file
                                      metadata, upload time, and review
                                      status.

  `BankDetails`                       Funda's official payment
                                      instructions.

  `Notification`                      Messages and status updates for
                                      users.

  `AuditLog`                          Records important administrative
                                      and payment-verification actions.
  -----------------------------------------------------------------------

A registration may have more than one payment-proof submission if an
earlier proof is rejected or replaced. Keep the history rather than
silently overwriting previous submissions.

## 12. Security, privacy, and safeguarding

Because the application may store information about school learners,
including children, privacy and safeguarding must be treated as core
requirements.

-   Use secure authentication and role-based access control.
-   Require parent/guardian contact and appropriate consent where
    required for minors.
-   Collect only information necessary to provide the programme.
-   Restrict each parent/guardian to their own linked learner records.
-   Restrict administrators to the functions needed for their
    responsibilities.
-   Store passwords using a modern password-hashing algorithm; never
    store plain-text passwords.
-   Protect sessions and sensitive endpoints.
-   Validate and safely store uploaded documents.
-   Encrypt data in transit and protect sensitive data at rest.
-   Maintain audit records for payment decisions and bank-detail
    changes.
-   Define retention and deletion rules for learner records and payment
    documents.
-   Publish a privacy notice explaining what information is collected,
    why it is collected, who can access it, and how long it is retained.
-   Review applicable South African privacy and child-protection
    obligations, including POPIA, before launch.

## 13. Important information Funda must provide before launch

The following details are intentionally left as configurable information
rather than being invented:

-   Official Funda contact details.
-   Official bank name and account holder.
-   Verified account number, account type, and branch code.
-   Payment reference format.
-   Programme fees and any registration fees.
-   Available grades and subjects.
-   Programme locations or online delivery details.
-   Programme days, times, and start dates.
-   Registration closing dates and payment deadlines.
-   Refund, cancellation, and withdrawal policies.
-   Whether learners register themselves or whether a parent/guardian
    must register on their behalf.
-   Whether one account can register multiple learners.
-   Administrator accounts and approval responsibilities.

## 14. Suggested implementation phases

### Phase 1 --- Core website and accounts

-   Home page and programme information.
-   Registration page.
-   Log-in and log-out.
-   Password reset.
-   Learner/parent dashboard.
-   Administrator account and protected admin area.

### Phase 2 --- Programme registration

-   Programme management.
-   Learner profiles.
-   Programme selection.
-   Registration references.
-   Registration status tracking.

### Phase 3 --- Bank transfer and proof of payment

-   Configurable bank details.
-   Payment instructions.
-   Proof-of-payment upload.
-   Private document storage.
-   Administrator payment verification.
-   Payment status history.

### Phase 4 --- Notifications and reporting

-   Email or SMS notifications, if required.
-   Registration and payment reports.
-   Audit log.
-   Search, filtering, and exports.

### Phase 5 --- Testing and launch readiness

-   Authentication and access-control tests.
-   Registration validation tests.
-   Payment-proof upload and file-security tests.
-   Payment approval and rejection tests.
-   Privacy and safeguarding review.
-   Backup, recovery, and deployment checks.

## 15. Acceptance criteria

The first release is ready for user acceptance testing when:

-   A new user can register and log in.
-   A user can register one or more learners, subject to Funda's chosen
    policy.
-   A learner can be registered for an available programme.
-   The system generates a unique registration reference.
-   The correct configured bank details and payment amount are
    displayed.
-   A user can upload proof of payment in an accepted format.
-   An authorised administrator can securely view the proof.
-   An administrator can confirm or reject the proof with a recorded
    decision.
-   The user can see the latest payment and registration status.
-   Users cannot access other users' learner records or payment
    documents.
-   Important administrative actions are recorded in an audit log.

------------------------------------------------------------------------

## 16. Recommended initial decisions

Before development begins, Funda should confirm:

1.  Whether registration is completed by the learner, parent/guardian,
    or either.
2.  Whether one account can register multiple learners.
3.  Which grades, subjects, and programme options are offered.
4.  The fee structure and payment deadlines.
5.  The official bank details and payment-reference format.
6.  Who is allowed to verify payments and approve registrations.
7.  Whether notifications should be sent by email, SMS, or both.

**Initial implementation recommendation:** Build the registration,
login, learner dashboard, administrator dashboard, configurable payment
instructions, and manual proof-of-payment verification first. This
provides a complete and manageable enrolment process without requiring
direct integration with a bank or payment gateway.
