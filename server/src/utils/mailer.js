// Sends account email through Brevo's HTTPS API. Owner: B.
// Without BREVO_API_KEY and MAIL_FROM, local development prints the link instead.
const config = require('../config');

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10000;

async function sendPasswordReset(to, link) {
  if (!config.brevoApiKey || !config.mailFrom) {
    // The link lets anyone holding it take over the account, so it never goes into production logs.
    if (config.isProduction) throw new Error('Email is not set up. Set BREVO_API_KEY and MAIL_FROM.');
    console.log(`Password reset link for ${to}: ${link}`);
    return;
  }

  const response = await fetch(BREVO_URL, {
    method: 'POST',
    headers: { 'api-key': config.brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Task Manager', email: config.mailFrom },
      to: [{ email: to }],
      subject: 'Reset your Task Manager password',
      textContent: [
        'Someone asked to reset the password for your Task Manager account.',
        `Set a new password here. The link works once and lasts 30 minutes:\n${link}`,
        "If it wasn't you, ignore this email. Your password stays the same.",
      ].join('\n\n'),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`The email service answered ${response.status}.`);
}

module.exports = { sendPasswordReset };
