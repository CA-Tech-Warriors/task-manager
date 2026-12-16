# password-reset Specification

## Purpose

Lets a person who has forgotten their password regain access to their account through a single-use link sent to their email address, without help from an admin.

## Requirements

### Requirement: Request a reset link
The system SHALL let a person who is not logged in request a password reset by submitting an email address, and SHALL send a reset link to that address when it belongs to an account.

#### Scenario: Starting from log in
- **WHEN** a person selects "Forgot password?" on the log in page
- **THEN** a page asking for their account email is shown, with a way back to log in

#### Scenario: Email belongs to an account
- **WHEN** the submitted email, ignoring surrounding spaces and letter case, matches an account's email
- **THEN** one email containing a reset link and stating how long the link lasts is sent to that account's email address
- **AND** the account's password is unchanged

#### Scenario: Missing or malformed email
- **WHEN** the submitted value is empty or not an email address
- **THEN** the system answers 400 with a message for the email field and sends nothing

### Requirement: Requests do not reveal whether an account exists
The system SHALL answer every well-formed reset request with the same status, message and on-screen confirmation, whether or not the email has an account and whether or not the email could be delivered.

#### Scenario: Unknown email
- **WHEN** a reset is requested for an email with no account
- **THEN** the response is 200 with the same message as for a known email, saying a link has been sent if the account exists
- **AND** no email is sent

#### Scenario: Email service fails
- **WHEN** the email cannot be sent for a known account
- **THEN** the response is unchanged and the failure is recorded in the server log without the reset link

### Requirement: Reset links expire and work once
A reset link SHALL be accepted only within 30 minutes of being issued and only while the account's password and email are unchanged since it was issued.

#### Scenario: Link used a second time
- **WHEN** a link that already set a new password is submitted again
- **THEN** it is rejected and the password stays as it is

#### Scenario: Expired link
- **WHEN** a link is submitted more than 30 minutes after it was issued
- **THEN** it is rejected and the password stays as it is

#### Scenario: Account changed since the link was issued
- **WHEN** the account's password or email has changed since the link was issued
- **THEN** the link is rejected

### Requirement: Set a new password with a valid link
The system SHALL let the holder of a valid reset link set a new password that meets the same rules as at sign-up.

#### Scenario: Successful reset
- **WHEN** a valid link is submitted with a password of 8 or more characters including a letter and a number
- **THEN** the password is replaced and stored only as a hash
- **AND** the old password no longer logs in and the new one does

#### Scenario: Weak password
- **WHEN** the new password does not meet the password rules
- **THEN** the system answers 400 with a message for the password field and the link remains usable

#### Scenario: Confirmation does not match
- **WHEN** the two password entries on the reset page differ
- **THEN** the page reports the mismatch and submits nothing

### Requirement: Invalid links are explained
The system SHALL answer a missing, altered, expired or used link with one 400 message that does not say which of these applies, and the reset page SHALL offer a way to request a new link.

#### Scenario: Bad link submitted
- **WHEN** a new password is submitted with an invalid link
- **THEN** the page says the link is invalid or has expired and links to the request page

#### Scenario: Reset page opened without a link
- **WHEN** the reset page is opened with no link token
- **THEN** it shows the same message instead of the password form

### Requirement: Reset links do not grant a session
A reset link SHALL NOT be accepted as a login credential, and a login token SHALL NOT be accepted to reset a password.

#### Scenario: Reset token used as a login token
- **WHEN** a reset token is sent as a bearer token to a protected route
- **THEN** the response is 401

#### Scenario: Login token used to reset
- **WHEN** a login token is submitted as a reset token
- **THEN** the reset is rejected

### Requirement: Reset returns to log in
After a successful reset the system SHALL take the person to the log in page with a confirmation, and SHALL NOT log them in automatically.

#### Scenario: Reset while logged out
- **WHEN** the new password is saved
- **THEN** the log in page is shown with a message that the password was updated

#### Scenario: Reset in a browser that is already logged in
- **WHEN** a reset succeeds in a browser holding a logged-in session
- **THEN** that browser's session is cleared and the log in page is shown, without bouncing to the dashboard

### Requirement: Reset attempts are limited
In production the system SHALL limit reset requests and reset submissions per network, and reset requests per email address, without counting them against the log in limit.

#### Scenario: Too many attempts from one network
- **WHEN** a network makes a sixth reset request, or a sixth reset submission, within 15 minutes
- **THEN** the response is 429 with a message to try again later

#### Scenario: Too many requests for one email
- **WHEN** a fourth reset is requested for the same email address within an hour
- **THEN** the response is 429, whether or not the address has an account

#### Scenario: Log in limit already reached
- **WHEN** a network has used up its log in attempts
- **THEN** it can still request a reset and submit a new password
