# Design

## Context

See [proposal.md](proposal.md) for motivation and [specs/password-reset/spec.md](specs/password-reset/spec.md) for behavior.

- Auth is stateless JWT (`server/src/utils/tokens.js`); `requireAuth` never reads the database.
- The schema is created with `sequelize.sync()` plus hand-written `ALTER TABLE`; there are no migrations.
- `authLimiter` is one shared instance for register and log in (5 per 15 minutes per IP, production only).
- Auth tests stub the models, so they run without a database. The client has no test runner.
- Deployed on Render's free tier: API as a web service, client as a static site with a `/*` rewrite.
- The server requires no email capability today. Node 20.19+ has `fetch` built in.

## Goals / Non-Goals

**Goals:**
- No schema change and no new npm package.
- Deploying without email configuration must not break the rest of the app.

**Non-Goals:**
- Revoking existing login tokens. That needs a database lookup in `requireAuth` and a new column.
- A general email or templating system, or a background job queue.

## Decisions

### Signed, stateless reset token instead of a token table
The token is a JWT `{ sub, purpose: 'password-reset' }`, expiring in 30 minutes, signed with a per-user key derived by HMAC from `JWT_SECRET`, the current `passwordHash` and the email. Changing the password changes the key, so every outstanding link stops working. A different key from login tokens means neither can be used as the other.

Verification reads `sub` without trusting it, loads that user, then verifies the signature with that user's key.

*Alternative:* a `password_reset_tokens` table holding hashed random tokens. It allows revoking a single link and auditing, but adds a model, relationship and cleanup to the database layer for little gain here.

The password update is conditional on the old hash (`where: { id, passwordHash }`), so two submissions of one link cannot both succeed.

### Link format
`${CLIENT_URL}/reset-password#token=<jwt>`. The URL fragment is not sent to the static host or in referrer headers, so tokens stay out of access logs. The base comes from configuration, never from the request's `Host` header.

### Brevo's HTTPS API through `fetch`
A small `server/src/utils/mailer.js` posts to Brevo with `BREVO_API_KEY` and `MAIL_FROM`, with a timeout.

*Alternatives:* Resend delivers only to the account owner's address until a domain is verified, and the project has no domain of its own. SMTP is likely blocked on Render's free tier.

Without configuration: outside production the mailer prints the link to the console; in production it logs an error naming the missing variables and never prints the link. Tests stub the mailer, so no test sends email.

### Same answer, sent before delivery
`forgot-password` looks the user up (exact match, as log in does), responds, and does not await the send; send errors are caught and logged. This keeps the response identical and avoids leaking account existence through email latency.

### Separate rate limiters
Three new limiter instances in `rateLimit.js`: forgot by IP, reset by IP, and forgot by lower-cased email (3 per hour). Reusing `authLimiter` would block the reset for exactly the people who just failed to log in. All stay disabled outside production, like the existing one.

### Client routes
`/forgot-password` and `/reset-password` sit outside both guards, so a logged-in browser can still use a link, or ask for a new one when its link is bad (under `GuestRoute` that button would bounce to the dashboard). On success the reset page calls `logout()` before navigating to `/login`, otherwise `GuestRoute` would send the person back to the dashboard. An invalid link is a 400 without field errors, so it cannot trigger the client's 401 session-expired handling.

## Risks / Trade-offs

- [Someone already logged in with a stolen token keeps access after a reset] → Tokens expire in 1 day (7 with "remember me"). Revocation can be a follow-up change.
- [The 30-minute link stays valid if a newer one is requested] → Accepted; all of them die on first use.
- [After 5 failed log ins, the log in after a reset is still blocked for the rest of the 15 minutes] → Accepted; the existing message says to wait. Clearing the log in limit on reset would let attackers clear it on demand.
- [Brevo mail sent from a free-mail sender address may be rewritten or land in spam] → Verify delivery to a real inbox before relying on it; the confirmation screen tells people to check spam.
- [Free plan send limit (reported as 300 a day)] → The rate limits keep normal use well below it.
- [The server sleeps or restarts right after responding, losing the send] → The person can request another link.

## Migration Plan

1. Create the Brevo account, verify a sender address and create an API key.
2. Set `BREVO_API_KEY` and `MAIL_FROM` on the Render web service, and confirm `CLIENT_URL` is the live client URL.
3. Merge to `staging`; both services redeploy. Reset a test account on the live app.

Rollback is reverting the merge. There is no data to migrate back.
