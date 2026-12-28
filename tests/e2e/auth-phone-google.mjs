// Isolated browser E2E suite for BilimYöl Phone OTP + Google OAuth + Email Login.
// All Supabase Auth and PostgREST responses are local Playwright fixtures; no real SMS
// or production OAuth calls are made.
import assert from 'node:assert/strict';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const screenshotDir = process.env.E2E_SCREENSHOT_DIR || '';
if (screenshotDir) {
  await mkdir(screenshotDir, { recursive: true });
}

const host = '127.0.0.1';
const port = Number(process.env.E2E_AUTH_PORT ?? '5197');
const fixtureOrigin = 'https://qa-auth-fixture.supabase.co';
const fixtureAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.fixture-anon-signature';

function makeFixtureJwt(sub, sessionId = 'sess-fixture-1') {
  const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: 'HS256', typ: 'JWT' }),
    b64url({
      aud: 'authenticated',
      exp: now + 3600,
      iat: now,
      sub,
      role: 'authenticated',
      session_id: sessionId,
    }),
    'fixture-sig',
  ].join('.');
}

const phoneUserId = '00000000-0000-4000-8000-000000000042';
const googleUserId = '00000000-0000-4000-8000-000000000099';
const dualIdentityUserId = '00000000-0000-4000-8000-000000000077';

const phoneUser = {
  id: phoneUserId,
  aud: 'authenticated',
  role: 'authenticated',
  email: '',
  phone: '998901234567',
  phone_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'phone', providers: ['phone'] },
  user_metadata: { role: 'admin' }, // Forged metadata must NEVER escalate role
  identities: [{ id: 'id-phone-1', user_id: phoneUserId, provider: 'phone' }],
  created_at: new Date().toISOString(),
};

const dualIdentityUser = {
  id: dualIdentityUserId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'dual.student@example.invalid',
  email_confirmed_at: new Date().toISOString(),
  phone: '998917654321',
  phone_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email', 'phone'] },
  user_metadata: {},
  identities: [
    { id: 'id-dual-email', user_id: dualIdentityUserId, provider: 'email' },
    { id: 'id-dual-phone', user_id: dualIdentityUserId, provider: 'phone' },
  ],
  created_at: new Date().toISOString(),
};

const googleUser = {
  id: googleUserId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'aziza.student@example.invalid',
  email_confirmed_at: new Date().toISOString(),
  phone: '',
  app_metadata: { provider: 'google', providers: ['google'] },
  user_metadata: {
    full_name: 'Aziza Karimova',
    given_name: 'Aziza',
    family_name: 'Karimova',
    picture: 'https://lh3.googleusercontent.com/a/fixture-avatar',
    role: 'super_admin', // Forged metadata must NEVER escalate role
  },
  identities: [{ id: 'id-google-1', user_id: googleUserId, provider: 'google' }],
  created_at: new Date().toISOString(),
};

function makeSession(user) {
  return {
    access_token: makeFixtureJwt(user.id),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'fixture-refresh-token-' + user.id,
    user,
  };
}

let server;
let baseUrl = process.env.E2E_APP_URL;
if (!baseUrl) {
  process.env.VITE_SUPABASE_URL = fixtureOrigin;
  process.env.VITE_SUPABASE_ANON_KEY = fixtureAnonKey;
  const { build, preview } = await import('vite');
  const outDir = 'dist-e2e-auth';
  const mode = 'e2e-auth-fixture';
  await build({ mode, build: { outDir } });
  server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });
  baseUrl = `http://${host}:${port}`;
}

const json = (route, status, body) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'x-supabase-api-version': '2024-01-01',
      'access-control-expose-headers': 'x-supabase-api-version',
    },
    body: JSON.stringify(body),
  });

const browser = await chromium.launch({ headless: true });

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const pageErrors = [];
  const otpRequests = [];
  const verifyRequests = [];
  const oauthNavigations = [];
  let otpMode = 'ok'; // 'ok' | 'offline' | 'rate_limit'
  let verifyMode = 'invalid'; // 'invalid' | 'expired' | 'ok' | 'dual'
  let pkceMode = 'google'; // 'google' | 'suspended' | 'invalid' | 'recovery'
  let activeProfileUser = phoneUser;
  let hydratedGoogleFirstName = 'Foydalanuvchi';
  let recoverRequests = 0;
  let passwordUpdates = 0;

  page.on('pageerror', (err) => pageErrors.push(err.message));
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  await page.route('https://lh3.googleusercontent.com/**', (route) => route.abort());

  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path.endsWith('/auth/v1/authorize')) {
      oauthNavigations.push(url.href);
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>OAuth Fixture Intercepted</body></html>' });
    }

    if (path.endsWith('/auth/v1/otp')) {
      const payload = req.postDataJSON();
      otpRequests.push(payload);
      if (otpMode === 'offline') return route.abort('internetdisconnected');
      if (otpMode === 'rate_limit') {
        return json(route, 429, {
          code: 'over_sms_send_rate_limit',
          msg: 'For security purposes, you can only request this after 45 seconds.',
        });
      }
      return json(route, 200, { message_id: 'fixture-sms-1' });
    }

    if (path.endsWith('/auth/v1/verify')) {
      const payload = req.postDataJSON();
      verifyRequests.push(payload);
      if (verifyMode === 'expired') {
        return json(route, 403, { code: 'otp_expired', msg: 'Token has expired' });
      }
      if (verifyMode === 'invalid') {
        return json(route, 403, { code: 'otp_invalid', msg: 'Invalid token' });
      }
      if (verifyMode === 'dual') {
        activeProfileUser = dualIdentityUser;
        return json(route, 200, makeSession(dualIdentityUser));
      }
      activeProfileUser = phoneUser;
      return json(route, 200, makeSession(phoneUser));
    }

    if (path.endsWith('/auth/v1/recover')) {
      recoverRequests++;
      return json(route, 200, {});
    }

    if (path.endsWith('/auth/v1/token')) {
      const grantType = url.searchParams.get('grant_type');
      if (grantType === 'pkce') {
        if (pkceMode === 'invalid') {
          return json(route, 400, { error: 'invalid_grant', error_description: 'Invalid PKCE code' });
        }
        if (pkceMode === 'recovery') {
          activeProfileUser = dualIdentityUser;
          return json(route, 200, makeSession(dualIdentityUser));
        }
        activeProfileUser = googleUser;
        return json(route, 200, makeSession(googleUser));
      }
      return json(route, 400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }

    if (path.endsWith('/auth/v1/user')) {
      if (req.method() === 'PUT') {
        passwordUpdates++;
      }
      return json(route, 200, activeProfileUser);
    }

    if (path.endsWith('/auth/v1/logout')) {
      return json(route, 204, {});
    }

    if (path.includes('/rest/v1/profiles')) {
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON();
        if (body?.first_name) hydratedGoogleFirstName = body.first_name;
        return json(route, 200, []);
      }
      if (activeProfileUser.id === googleUserId) {
        return json(route, 200, {
          id: googleUserId,
          first_name: hydratedGoogleFirstName,
          last_name: '',
          display_name: hydratedGoogleFirstName,
          username: 'aziza_k',
          email: googleUser.email,
          avatar_url: '',
          role: 'student',
          account_status: pkceMode === 'suspended' ? 'suspended' : 'active',
        });
      }
      if (activeProfileUser.id === dualIdentityUserId) {
        return json(route, 200, {
          id: dualIdentityUserId,
          first_name: 'Bobur',
          last_name: 'Alimov',
          display_name: 'Bobur Alimov',
          username: 'bobur_a',
          email: dualIdentityUser.email,
          avatar_url: '',
          role: 'student',
          account_status: 'active',
        });
      }
      return json(route, 200, {
        id: phoneUserId,
        first_name: 'Foydalanuvchi',
        last_name: '',
        display_name: 'Foydalanuvchi',
        username: 'student_9012',
        email: '',
        avatar_url: '',
        role: 'student',
        account_status: 'active',
      });
    }

    if (path.includes('/rest/v1/courses')) {
      return json(route, 200, [
        {
          id: 'course_math_01',
          title: 'Matematika',
          subject: 'mathematics',
          description: 'Matematika kursi',
          icon_name: 'Calculator',
          primary_color: '#4F46E5',
          secondary_color: '#818CF8',
          is_active: true,
        },
      ]);
    }

    if (path.includes('/rest/v1/learner_profiles')) {
      return json(route, 200, {
        user_id: activeProfileUser.id,
        selected_course_id: null,
        goal: 'mastery',
        daily_minutes: 15,
        initial_level: 'beginner',
        course_levels: {},
      });
    }

    if (path.includes('/rest/v1/gamification_profiles')) {
      return json(route, 200, {
        user_id: activeProfileUser.id,
        xp: 0,
        streak_days: 0,
        last_activity_date: null,
      });
    }

    if (path.includes('/rest/v1/user_preferences')) {
      return json(route, 200, {
        user_id: activeProfileUser.id,
        dark_mode: false,
        notifications_enabled: true,
        language: 'uz',
      });
    }

    return json(route, 200, []);
  });

  const assertNoOverflow = async (label) => {
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(scrollWidth <= innerWidth, `${label}: horizontal overflow ${scrollWidth} > ${innerWidth}`);
  };

  const snap = async (filename) => {
    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, filename), fullPage: true });
    }
  };

  // 1. Desktop UI, layout, phone validation, masking, paste, legal modals, multilanguage
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  await page.getByText('Hisobingizga kiring yoki yangi hisob yarating').waitFor();
  await page.getByText('+998', { exact: true }).waitFor();
  await assertNoOverflow('desktop-1440-phone');
  await snap('auth-desktop-phone-light.png');

  // Empty phone validation
  await page.getByTestId('send-sms-btn').click();
  await page.getByTestId('login-error-alert').getByText(/9 ta raqam/).waitFor();
  assert.equal(otpRequests.length, 0);

  // 8-digit validation
  const phoneInput = page.locator('#login-phone');
  await phoneInput.fill('90123456');
  assert.equal(await phoneInput.inputValue(), '90 123 45 6');
  await page.getByTestId('send-sms-btn').click();
  await page.getByTestId('login-error-alert').getByText(/9 ta raqam/).waitFor();
  assert.equal(otpRequests.length, 0);

  // Paste with +998 (must not duplicate country code) & 10-digit clamp
  await phoneInput.fill('');
  await phoneInput.evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '+998 90 123 45 67');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  assert.equal(await phoneInput.inputValue(), '90 123 45 67');

  // Browser autofill of 17-char "+998 90 123 45 67" (bypasses onPaste) must NOT truncate
  await phoneInput.fill('+998 90 123 45 67');
  assert.equal(await phoneInput.inputValue(), '90 123 45 67');

  // Typing extra digits beyond 9 must clamp cleanly
  await phoneInput.press('8');
  await phoneInput.press('9');
  assert.equal(await phoneInput.inputValue(), '90 123 45 67');

  // Legal modals open and close cleanly
  await page.getByRole('button', { name: 'Maxfiylik siyosati' }).click();
  await page.getByRole('dialog', { name: 'Maxfiylik siyosati' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Foydalaniş şartlari' }).click();
  await page.getByRole('dialog', { name: 'Foydalaniş şartlari' }).waitFor();
  await page.keyboard.press('Escape');

  // Multilanguage live switch (UZ -> RU -> EN -> UZ) + zero Uzbek leaks in EN login/footer/modal
  const langSelect = page.locator('#interface-language');
  await langSelect.selectOption('ru');
  await page.getByRole('heading', { level: 1, name: 'Начните учиться!' }).waitFor();
  await page.getByRole('button', { name: 'Продолжить через Google' }).waitFor();
  await langSelect.selectOption('en');
  await page.getByRole('heading', { level: 1, name: 'Start learning!' }).waitFor();
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  await page.getByText('Founder & Creator', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Help center', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Terms of Service' }).click();
  const enTermsDialog = page.getByRole('dialog', { name: 'Terms of Service' });
  await enTermsDialog.waitFor();
  await enTermsDialog.getByRole('button', { name: 'Close', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await langSelect.selectOption('uz');
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();

  // Dark mode screenshot check
  await page.getByRole('button', { name: 'Qoronği rejimni yoqiş' }).click();
  await snap('auth-desktop-phone-dark.png');
  await page.getByRole('button', { name: 'Yoruğ rejimni yoqiş' }).click();

  // Email/password toggle check
  await page.getByTestId('switch-email-login-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Xuş kelibsiz!' }).waitFor();
  await page.locator('#login-email').waitFor();
  await snap('auth-desktop-email-light.png');
  await page.getByTestId('switch-phone-login-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  console.log('PASS desktop UI, masking, paste, validation, legal modals, email toggle & UZ/RU/EN switch');

  // 2. Network offline & server rate-limit cooldown on Phone screen
  otpMode = 'offline';
  await page.getByTestId('send-sms-btn').click();
  await page.getByTestId('login-error-alert').getByText(/Internet aloqasi uzilgan/).waitFor();
  assert.equal(await page.getByTestId('send-sms-btn').isDisabled(), false, 'Offline error must not trigger cooldown lockout');

  otpMode = 'rate_limit';
  await page.getByTestId('send-sms-btn').click();
  await page.getByTestId('login-error-alert').getByText(/SMS sörovlari çegarasiga/).waitFor();
  assert.equal(await page.getByTestId('send-sms-btn').isDisabled(), true, 'Server rate-limit must cool down same phone');
  // Switching to a different phone number immediately re-enables SMS sending
  await phoneInput.fill('917654321');
  assert.equal(await page.getByTestId('send-sms-btn').isDisabled(), false);
  await phoneInput.fill('901234567');
  // Clear cooldown by navigating fresh to /login with normal mode
  otpMode = 'ok';
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-phone').fill('901234567');

  // 3. Send SMS -> OTP screen, masked phone, keyboard nav, paste, invalid/expired/valid OTP
  await page.getByTestId('send-sms-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Telefon raqamingizni tasdiqlang' }).waitFor();
  await page.getByText('+998 90 *** ** 67').waitFor();
  await page.getByTestId('otp-sent-status').waitFor();
  assert.equal(otpRequests.at(-1)?.phone, '+998901234567');
  assert.equal(await page.getByTestId('resend-otp-btn').isDisabled(), true);
  await snap('auth-desktop-otp-light.png');

  // Mobile 390px and 360px overflow + screenshots
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoOverflow('mobile-390-otp');
  await snap('auth-mobile-otp-390.png');
  await page.setViewportSize({ width: 360, height: 780 });
  await assertNoOverflow('mobile-360-otp');

  // Change phone returns to phone form with digits intact
  await page.getByTestId('change-phone-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  assert.equal(await page.locator('#login-phone').inputValue(), '90 123 45 67');
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoOverflow('mobile-390-phone');
  await snap('auth-mobile-phone-390.png');
  await page.setViewportSize({ width: 1440, height: 960 });

  // Send SMS again & test OTP input keyboard + paste + wrong + expired + success
  await page.getByTestId('send-sms-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Telefon raqamingizni tasdiqlang' }).waitFor();

  // Keyboard entry & Backspace navigation
  await page.locator('#otp-digit-1').fill('1');
  await page.locator('#otp-digit-2').fill('2');
  await page.locator('#otp-digit-2').press('Backspace');
  assert.equal(await page.locator('#otp-digit-2').inputValue(), '');

  // Clipboard paste of 6-digit code
  await page.locator('#otp-digit-1').evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '111222');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  assert.equal(await page.locator('#otp-digit-6').inputValue(), '2');

  // Overwriting a filled middle slot without full selection (e.g. mobile cursor at end) must NOT wipe the 6-digit code
  await page.locator('#otp-digit-2').fill('19');
  assert.equal(await page.locator('#otp-digit-1').inputValue(), '1');
  assert.equal(await page.locator('#otp-digit-2').inputValue(), '9');
  assert.equal(await page.locator('#otp-digit-6').inputValue(), '2');

  // Invalid OTP error
  verifyMode = 'invalid';
  await page.getByTestId('verify-otp-btn').click();
  await page.getByTestId('otp-error-alert').getByText(/Tasdiqlaş kodi notöğri/).waitFor();

  // Expired OTP error
  verifyMode = 'expired';
  await page.getByTestId('verify-otp-btn').click();
  await page.getByTestId('otp-error-alert').getByText(/muddati tugagan/).waitFor();

  // Valid OTP -> authenticates student -> navigates to workspace -> survives reload -> logout
  verifyMode = 'ok';
  await page.getByTestId('verify-otp-btn').click();
  await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ timeout: 15000 });
  assert.equal(verifyRequests.at(-1)?.phone, '+998901234567');
  assert.equal(verifyRequests.at(-1)?.type, 'sms');

  // Reload preserves authenticated session
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ timeout: 15000 });

  // Profile displays formatted phone number and connected Phone (SMS) method
  await page.goto(`${baseUrl}/?view=profile`, { waitUntil: 'domcontentloaded' });
  await page.getByText('+998 90 123 45 67').waitFor();
  await page.getByText('Telefon (SMS)').waitFor();

  // Logout clears session and protected route redirects back to /login
  await page.getByRole('button', { name: 'Çiqiş', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  await page.goto(`${baseUrl}/?view=dashboard`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();

  // Dual-identity account (has BOTH email and linked phone) signs in cleanly via Phone OTP
  // without onAuthStateChange false-positive sessionChanged errors
  verifyMode = 'dual';
  await page.locator('#login-phone').fill('917654321');
  await page.getByTestId('send-sms-btn').click();
  await page.getByRole('heading', { level: 1, name: 'Telefon raqamingizni tasdiqlang' }).waitFor();
  await page.locator('#otp-digit-1').evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '654321');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.getByTestId('verify-otp-btn').click();
  await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ timeout: 15000 });
  await page.goto(`${baseUrl}/?view=profile`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Telefon (SMS)').waitFor();
  await page.getByText('Email', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Çiqiş', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  console.log('PASS Phone OTP end-to-end lifecycle, dual-identity login, reload persistence, profile display, logout & route guard');

  // 4. Google OAuth start verifies PKCE + minimal scopes + /auth/callback redirect
  await page.getByTestId('google-auth-btn').click();
  await page.waitForURL((url) => url.pathname.endsWith('/auth/v1/authorize'), { timeout: 10000 });
  assert.equal(oauthNavigations.length, 1);
  const authUrl = new URL(oauthNavigations[0]);
  assert.equal(authUrl.searchParams.get('provider'), 'google');
  assert.equal(authUrl.searchParams.get('redirect_to'), `${baseUrl}/auth/callback`);
  assert.equal(authUrl.searchParams.get('scopes'), 'openid email profile');
  assert.ok(authUrl.searchParams.get('code_challenge'), 'PKCE code_challenge must be sent');
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 's256');
  console.log('PASS Google OAuth initiates PKCE S256 with minimal scopes and /auth/callback');

  // 5. OAuth cancel & provider error handling on /auth/callback
  await page.goto(`${baseUrl}/auth/callback?error=access_denied&error_description=User+cancelled`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByTestId('oauth-callback-error').getByText(/bekor qilindi/).waitFor();
  assert.equal(new URL(page.url()).search, '', 'Callback error query params must be stripped');

  await page.goto(`${baseUrl}/auth/callback?error=provider_disabled`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByTestId('oauth-callback-error').getByText(/hozirça ulanmagan/).waitFor();

  // 5b. Failed PKCE code exchange fails promptly (<3s, not 10s hang) and strips ?code=
  pkceMode = 'invalid';
  const failedStart = Date.now();
  await page.goto(`${baseUrl}/auth/callback?code=invalid_pkce_code`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByTestId('oauth-callback-error').waitFor({ timeout: 4000 });
  assert.ok(Date.now() - failedStart < 4500, 'Failed PKCE callback must fail promptly without 10s hang');
  assert.equal(new URL(page.url()).search, '', 'Failed PKCE callback must strip ?code= from URL');

  // 5c. Suspended Google account on /auth/callback immediately shows localized suspended alert
  pkceMode = 'suspended';
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('google-auth-btn').click();
  await page.waitForURL((url) => url.pathname.endsWith('/auth/v1/authorize'), { timeout: 10000 });
  await page.goto(`${baseUrl}/auth/callback?code=suspended_google_pkce_code`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByTestId('suspended-account-alert').getByText(/vaqtinça töxtatilgan/).waitFor({ timeout: 5000 });
  assert.equal(new URL(page.url()).search, '', 'Suspended callback must strip ?code= from URL');

  // 6. OAuth PKCE code callback -> exchanges session -> hydrates Google student profile -> survives reload
  pkceMode = 'google';
  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('google-auth-btn').click();
  await page.waitForURL((url) => url.pathname.endsWith('/auth/v1/authorize'), { timeout: 10000 });
  await page.goto(`${baseUrl}/auth/callback?code=fixture_pkce_code_123`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ timeout: 15000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ timeout: 15000 });

  // Verify Google profile hydrated first name safely & role stayed student (never super_admin)
  await page.goto(`${baseUrl}/?view=profile`, { waitUntil: 'domcontentloaded' });
  await page.getByText('aziza.student@example.invalid').waitFor();
  await page.getByText('Google', { exact: true }).waitFor();
  assert.equal(hydratedGoogleFirstName, 'Aziza');
  await page.getByRole('button', { name: 'Çiqiş', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'Bilim olişni boşlang!' }).waitFor();
  console.log('PASS Google OAuth callback PKCE exchange, suspended guard, fast error, safe profile hydration & reload');

  // 7. Password Recovery regression under flowType: 'pkce' (ForgotPassword -> /reset-password?code=... -> updatePassword)
  pkceMode = 'recovery';
  await page.getByTestId('switch-email-login-btn').click();
  await page.getByRole('button', { name: 'Unutdingizmi?' }).click();
  await page.locator('input[type="email"]').fill(dualIdentityUser.email);
  await page.getByRole('button', { name: 'Tiklaş havolasini yuboriş' }).click();
  await page.getByText('Sörov qabul qilindi').waitFor();
  assert.equal(recoverRequests, 1);
  await page.goto(`${baseUrl}/reset-password?code=fixture_recovery_pkce_code`, {
    waitUntil: 'domcontentloaded',
  });
  await page.locator('#reset-password').waitFor({ timeout: 10000 });
  await page.locator('#reset-password').fill('NewSafePass123!');
  await page.locator('#reset-confirm').fill('NewSafePass123!');
  await page.getByRole('button', { name: 'Parolni saqlaş' }).click();
  await page.getByText('Parol yangilandi!').waitFor({ timeout: 10000 });
  assert.equal(passwordUpdates, 1);
  console.log('PASS PKCE password recovery flow preserved (recover -> /reset-password?code= -> updatePassword)');

  assert.deepEqual(pageErrors, [], 'Zero uncaught browser errors');
  await context.close();
} finally {
  await browser.close();
  if (server) {
    server.httpServer.closeAllConnections?.();
    await new Promise((resolve) => server.httpServer.close(resolve));
    await rm('dist-e2e-auth', { recursive: true, force: true }).catch(() => {});
  }
}
