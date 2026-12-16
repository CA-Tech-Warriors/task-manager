# Tasks

Before editing shared or teammate-owned files (`server/src/config/index.js`, `docs/API.md`, `client/`, `server/postman/`, `README.md`), post in the team chat (see CONTRIBUTING.md).

**Status (2026-12-14):** built and tested locally, including a real email through Brevo. The live release (see Workflow follow-up) is still to do.

## 1. Email sending

- [x] 1.1 Create a Brevo account, verify a sender address and create an API key; verify by sending one test email to an inbox outside the account
- [x] 1.2 Add `BREVO_API_KEY` and `MAIL_FROM` to `server/src/config/index.js`, `server/.env.example` and the README variable table; verify the server still starts with neither set
- [x] 1.3 Add `server/src/utils/mailer.js` (Brevo over `fetch`, with a timeout, and the fallbacks in design.md); verify with Mocha tests that stub `fetch` for the request sent, a provider error, the development console link, and no link logged in production

## 2. API

- [x] 2.1 Add reset token sign and verify helpers to `server/src/utils/tokens.js`; verify with tests for expiry, tampering, changed password hash, changed email, and that reset and login tokens are not interchangeable
- [x] 2.2 Add the three reset rate limiters to `server/src/middleware/rateLimit.js`; verify with tests for the 429 cases and that an exhausted log in limit does not block reset
- [x] 2.3 Add `POST /api/auth/forgot-password` (validator, route, controller); verify with tests for known email, unknown email, mail failure and invalid email, with identical responses for the first three
- [x] 2.4 Add `POST /api/auth/reset-password` with body `{ token, password }` and a conditional update on the old hash; verify with tests for success then log in, reused link, expired link, weak password and missing token
- [x] 2.5 Document both endpoints in `docs/API.md` and add their validation and invalid-token cases to the Postman collection; verify `npm run test:postman -w server` passes locally

## 3. Client

- [x] 3.1 Add the two calls to `authApi`, the `/forgot-password` page and route, and the "Forgot password?" link on Login; verify in the browser that a known and an unknown email show the same confirmation and an empty field shows an error
- [x] 3.2 Add the `/reset-password` page and route outside both guards, with confirm field and password rules; verify in the browser the success, mismatch, weak password, bad link and missing link cases
- [x] 3.3 Clear any session on success and show the confirmation on Login; verify that resetting while logged in ends on the log in page, not the dashboard
- [x] 3.4 Check both new pages by keyboard only, in light and dark themes and at phone width; verify labels, error announcements and focus behave like the existing auth pages

## 4. Integration and release

- [x] 4.1 Run `npm run format`, `npm test` and `npm run build`; verify all pass
- [x] 4.2 Run the whole loop locally against a real database: request, open the console link, set a password, log in; verify the old password fails and the link cannot be reused
- [x] 4.3 Add password reset to the README feature list and describe the Brevo setup; verify the steps match what was done in 1.1 and 1.2

## Workflow follow-up

- Set `BREVO_API_KEY`, `MAIL_FROM` and `CLIENT_URL` on the Render web service, merge to `staging`, then reset a test account on the live app and confirm the email arrives.
- Archive the change after review.
