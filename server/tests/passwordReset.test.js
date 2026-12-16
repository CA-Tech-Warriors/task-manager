// Password reset. Owner: B
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { api } = require('./helpers');
const config = require('../src/config');
const { state } = require('../src/db');
const { User } = require('../src/models');
const mailer = require('../src/utils/mailer');
const { signToken, signResetToken, verifyResetToken, verifyToken } = require('../src/utils/tokens');

describe('Auth password reset', () => {
  const restore = [];
  let ipCounter = 0;

  const stub = (object, key, replacement) => {
    const original = object[key];
    restore.push(() => {
      object[key] = original;
    });
    object[key] = replacement;
  };

  const makeAccount = async (overrides = {}) => ({
    id: 7,
    username: 'alice',
    email: 'alice@example.com',
    passwordHash: await bcrypt.hash('OldPass1', 10),
    ...overrides,
  });

  // A one-account database: enough for the lookups and the conditional update.
  const useAccount = (account) => {
    stub(User, 'scope', () => ({
      // The controller matches on lower(email): where.logic holds the lowercased address.
      findOne: async ({ where }) => (where.logic === account.email.toLowerCase() ? account : null),
      findByPk: async (id) => (Number(id) === account.id ? { ...account } : null),
    }));
    stub(User, 'update', async (values, { where }) => {
      if (where.id !== account.id || where.passwordHash !== account.passwordHash) return [0];
      Object.assign(account, values);
      return [1];
    });
  };

  // The controller answers before sending, so give the send a turn to run.
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  // A fresh network address per test, so rate limit counts don't carry over.
  const nextIp = () => {
    ipCounter += 1;
    return `10.1.0.${ipCounter}`;
  };

  beforeEach(() => {
    const connected = state.connected;
    restore.push(() => {
      state.connected = connected;
    });
    state.connected = true;
    for (const key of ['isProduction', 'brevoApiKey', 'mailFrom']) stub(config, key, config[key]);
    config.brevoApiKey = '';
    config.mailFrom = '';
  });

  afterEach(() => {
    while (restore.length) restore.pop()();
  });

  describe('mailer', () => {
    const link = 'http://localhost:5173/reset-password#token=secret-token';

    const captureLog = (method) => {
      const lines = [];
      stub(console, method, (...args) => lines.push(args.join(' ')));
      return lines;
    };

    it('sends the link through Brevo with the configured sender', async () => {
      config.brevoApiKey = 'key-123';
      config.mailFrom = 'sender@example.com';
      let seen;
      stub(global, 'fetch', async (url, options) => {
        seen = { url, options };
        return { ok: true, status: 201 };
      });

      await mailer.sendPasswordReset('alice@example.com', link);

      const body = JSON.parse(seen.options.body);
      assert.equal(seen.url, 'https://api.brevo.com/v3/smtp/email');
      assert.equal(seen.options.headers['api-key'], 'key-123');
      assert.ok(seen.options.signal);
      assert.equal(body.sender.email, 'sender@example.com');
      assert.deepEqual(body.to, [{ email: 'alice@example.com' }]);
      assert.ok(body.textContent.includes(link));
      assert.match(body.textContent, /30 minutes/);
    });

    it('fails without repeating the link when Brevo answers with an error', async () => {
      config.brevoApiKey = 'key-123';
      config.mailFrom = 'sender@example.com';
      stub(global, 'fetch', async () => ({ ok: false, status: 401 }));

      await assert.rejects(mailer.sendPasswordReset('alice@example.com', link), (err) => {
        assert.match(err.message, /401/);
        assert.ok(!err.message.includes('secret-token'));
        return true;
      });
    });

    it('prints the link in development when email is not set up', async () => {
      const lines = captureLog('log');
      await mailer.sendPasswordReset('alice@example.com', link);
      assert.ok(lines.join('\n').includes(link));
    });

    it('never logs the link in production', async () => {
      config.isProduction = true;
      const lines = captureLog('log');
      await assert.rejects(mailer.sendPasswordReset('alice@example.com', link), /BREVO_API_KEY and MAIL_FROM/);
      assert.equal(lines.length, 0);
    });
  });

  describe('reset tokens', () => {
    it('are accepted only for the same password hash and email', async () => {
      const account = await makeAccount();
      const token = signResetToken(account);

      assert.equal(verifyResetToken(token, account), true);
      assert.equal(verifyResetToken(token, { ...account, passwordHash: 'changed' }), false);
      assert.equal(verifyResetToken(token, { ...account, email: 'new@example.com' }), false);
      assert.equal(verifyResetToken(`${token.slice(0, -2)}xx`, account), false);
    });

    it('expire after 30 minutes', async () => {
      const account = await makeAccount();
      const token = signResetToken(account);
      const { iat, exp } = jwt.decode(token);
      assert.equal(exp - iat, 30 * 60);

      stub(Date, 'now', () => (exp + 1) * 1000);
      assert.equal(verifyResetToken(token, account), false);
    });

    it('cannot be swapped with login tokens', async () => {
      const account = await makeAccount();
      const resetToken = signResetToken(account);

      assert.throws(() => verifyToken(resetToken));
      assert.equal(verifyResetToken(signToken(account), account), false);

      const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${resetToken}`);
      assert.equal(res.status, 401);
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    const forgot = (email) => api().post('/api/auth/forgot-password').send({ email });

    it('sends one link for a known email and answers the same for an unknown one', async () => {
      const account = await makeAccount();
      useAccount(account);
      const sent = [];
      stub(mailer, 'sendPasswordReset', async (to, link) => sent.push({ to, link }));

      const known = await forgot('  alice@example.com  ');
      const unknown = await forgot('nobody@example.com');
      await settle();

      assert.equal(known.status, 200);
      assert.equal(unknown.status, 200);
      assert.deepEqual(known.body, unknown.body);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].to, 'alice@example.com');
      assert.ok(sent[0].link.startsWith(`${config.clientUrl}/reset-password#token=`));
      assert.equal(verifyResetToken(sent[0].link.split('#token=')[1], account), true);
    });

    it('finds the account whatever the letter case of the email', async () => {
      const account = await makeAccount({ email: 'Alice@Example.com' });
      useAccount(account);
      const sent = [];
      stub(mailer, 'sendPasswordReset', async (to, link) => {
        sent.push({ to, link });
      });

      const res = await forgot('  aLICE@example.COM ');
      await settle();

      assert.equal(res.status, 200);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].to, 'Alice@Example.com');
    });

    it('answers the same when the email cannot be sent, and logs no link', async () => {
      useAccount(await makeAccount());
      const errors = [];
      stub(console, 'error', (...args) => errors.push(args.join(' ')));
      stub(mailer, 'sendPasswordReset', async () => {
        throw new Error('The email service answered 500.');
      });

      const res = await forgot('alice@example.com');
      await settle();
      const unknown = await forgot('nobody@example.com');

      assert.equal(res.status, 200);
      assert.deepEqual(res.body, unknown.body);
      assert.equal(errors.length, 1);
      assert.match(errors[0], /answered 500/);
      assert.ok(!errors[0].includes('token='));
    });

    it('answers 400 for a missing, malformed or non-text email and sends nothing', async () => {
      const sent = [];
      stub(mailer, 'sendPasswordReset', async () => sent.push(1));

      for (const email of [undefined, '', 'not-an-email', ['alice@example.com']]) {
        const res = await forgot(email);
        assert.equal(res.status, 400);
        assert.ok(res.body.errors.email);
      }
      assert.equal(sent.length, 0);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    const reset = (body) => api().post('/api/auth/reset-password').send(body);
    const INVALID = 'This reset link is invalid or has expired.';

    it('replaces the password once, after which only the new one logs in', async () => {
      const account = await makeAccount();
      useAccount(account);
      const token = signResetToken(account);

      const first = await reset({ token, password: 'NewPass2' });
      assert.equal(first.status, 200);
      assert.equal(first.body.token, undefined);
      assert.equal(await bcrypt.compare('NewPass2', account.passwordHash), true);
      assert.equal(await bcrypt.compare('OldPass1', account.passwordHash), false);

      stub(User, 'scope', () => ({ findOne: async () => ({ ...account, toJSON: () => account }) }));
      const login = (password) => api().post('/api/auth/login').send({ username: 'alice', password });
      assert.equal((await login('NewPass2')).status, 200);
      assert.equal((await login('OldPass1')).status, 401);

      useAccount(account);
      const second = await reset({ token, password: 'Another3' });
      assert.equal(second.status, 400);
      assert.equal(second.body.message, INVALID);
      assert.equal(await bcrypt.compare('NewPass2', account.passwordHash), true);
    });

    it('gives one message for a missing, garbled, expired or login token', async () => {
      const account = await makeAccount();
      useAccount(account);
      const originalHash = account.passwordHash;
      const expired = jwt.sign(
        { sub: '7', purpose: 'password-reset', exp: Math.floor(Date.now() / 1000) - 60 },
        'any-key',
      );
      const hugeId = jwt.sign({ sub: '99999999999' }, 'any-key');
      const badJson = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.bm90anNvbg.sig`;

      for (const token of [undefined, '', 'garbage', badJson, hugeId, expired, signToken(account), 123]) {
        const res = await reset({ token, password: 'NewPass2' });
        assert.equal(res.status, 400, `token ${token}`);
        assert.deepEqual(res.body, { message: INVALID });
      }
      assert.equal(account.passwordHash, originalHash);
    });

    it('rejects a weak password and leaves the link usable', async () => {
      const account = await makeAccount();
      useAccount(account);
      const token = signResetToken(account);

      const weak = await reset({ token, password: 'short' });
      assert.equal(weak.status, 400);
      assert.ok(weak.body.errors.password);

      assert.equal((await reset({ token, password: 'NewPass2' })).status, 200);
    });
  });

  describe('rate limits (production)', () => {
    const post = (path, ip, body = {}) => api().post(path).set('X-Forwarded-For', ip).send(body);

    beforeEach(() => {
      config.isProduction = true;
      state.connected = false; // Limits apply before the database is touched.
    });

    for (const path of ['/api/auth/forgot-password', '/api/auth/reset-password']) {
      it(`answers 429 to the sixth request from one network on ${path}`, async () => {
        const ip = nextIp();
        const statuses = [];
        for (let i = 0; i < 6; i += 1) statuses.push((await post(path, ip)).status);
        assert.ok(statuses.slice(0, 5).every((status) => status !== 429));
        assert.equal(statuses[5], 429);
      });
    }

    it('answers 429 to the fourth request for one email, from any network', async () => {
      const statuses = [];
      for (const email of ['bob@example.com', 'BOB@example.com', ' bob@example.com ', 'Bob@Example.com']) {
        statuses.push((await post('/api/auth/forgot-password', nextIp(), { email })).status);
      }
      assert.ok(statuses.slice(0, 3).every((status) => status !== 429));
      assert.equal(statuses[3], 429);
    });

    it('still allows a reset after the log in limit is used up', async () => {
      const ip = nextIp();
      let login;
      for (let i = 0; i < 6; i += 1) login = await post('/api/auth/login', ip);
      assert.equal(login.status, 429);

      const forgot = await post('/api/auth/forgot-password', ip, { email: 'carol@example.com' });
      const reset = await post('/api/auth/reset-password', ip, { token: 'x', password: 'NewPass2' });
      assert.notEqual(forgot.status, 429);
      assert.notEqual(reset.status, 429);
    });
  });
});
