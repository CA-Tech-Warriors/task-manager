# Proposal

## Why

Someone who forgets their password is locked out for good: the only way to change a password is from the Profile page, which requires being logged in. The app needs a self-service way back in.

## What Changes

- Add a "Forgot password?" link on the log in page.
- Add a page where a person enters their account email and requests a reset link. The answer is the same whether or not an account exists.
- Email a one-time, time-limited reset link through an HTTPS email service (Brevo). In local development without an API key, the link is printed in the server console instead.
- Add a page where the link is used to set a new password, after which the person logs in with it.
- Add two public API endpoints: `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`.
- Rate limit both endpoints separately from log in, so that failed log ins don't block a reset request.

Not included: ending sessions that are already logged in when the password is reset (they still expire as they do today), email address verification at sign-up, and account recovery for someone who no longer has access to their email.

## Capabilities

### New Capabilities

- `password-reset`: recovering access to an account through an emailed, single-use reset link, from requesting it to logging in with the new password.

### Modified Capabilities

None. The project has no existing specs.

## Impact

- **API:** two new public routes under `/api/auth`; existing routes are unchanged.
- **Server:** auth routes, controller, validators, rate limiting, config, and a new email sending module. No database schema change.
- **Client:** Login page, two new pages, routes in `App.jsx`, and the API helper.
- **External service:** a Brevo account, API key and verified sender address are needed for real email. No new npm packages.
- **Configuration:** new `BREVO_API_KEY` and `MAIL_FROM` variables, set on Render; existing `CLIENT_URL` is used to build the link.
- **Docs and tests:** `docs/API.md`, `README.md`, `server/.env.example`, Mocha auth tests and the Postman collection.
