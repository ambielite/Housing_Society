const crypto = require('node:crypto');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
let cachedAccessToken = null;

const base64url = (value) => Buffer.from(value).toString('base64url');

const getServiceAccount = () => {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    (encoded ? Buffer.from(encoded, 'base64').toString('utf8') : '');
  if (!raw.trim()) return null;
  const account = JSON.parse(raw);
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('Firebase service account must include project_id, client_email, and private_key');
  }
  account.private_key = account.private_key.replace(/\\n/g, '\n');
  return account;
};

const getAccessToken = async (account) => {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.value;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: account.client_email,
    scope: FCM_SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(account.private_key, 'base64url')}`;

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    throw new Error(body.error_description || body.error || `Firebase OAuth returned ${response.status}`);
  }
  cachedAccessToken = {
    value: body.access_token,
    expiresAt: Date.now() + Number(body.expires_in || 3600) * 1000,
  };
  return body.access_token;
};

const toFcmData = (notification) => {
  const data = {
    notificationId: String(notification.id),
    referenceType: String(notification.reference_type || ''),
    referenceId: String(notification.reference_id || ''),
  };
  const values = notification.data && typeof notification.data === 'object'
    ? notification.data
    : {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) {
      data[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
  }
  return data;
};

const sendToDevice = async (notification, device) => {
  if (device.identifier_type !== 'TOKEN') {
    const error = new Error('Device does not contain an FCM registration token');
    error.fcmStatus = 'UNREGISTERED';
    throw error;
  }
  const account = getServiceAccount();
  if (!account) throw new Error('Firebase push credentials are not configured');
  const token = await getAccessToken(account);
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: device.token,
          notification: {
            title: notification.title || notification.subject || 'Subhanivas',
            body: notification.message || 'You have a new notification.',
          },
          data: toFcmData(notification),
          android: {
            priority: 'HIGH',
            notification: {
              channel_id: 'subhanivas_notifications',
              icon: 'ic_stat_subhanivas',
              tag: String(notification.id),
              sound: 'default',
              default_sound: true,
              default_vibrate_timings: true,
            },
          },
          apns: {
            headers: { 'apns-collapse-id': String(notification.id) },
            payload: { aps: { sound: 'default' } },
          },
        },
      }),
    },
  );
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.name) {
    const error = new Error(body.error?.message || `Firebase Messaging returned ${response.status}`);
    error.fcmStatus = body.error?.status;
    throw error;
  }
  return body.name;
};

const isConfigured = () => Boolean(
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_BASE64,
);

module.exports = { isConfigured, sendToDevice };
