// api/send.js
import nodemailer from 'nodemailer';
import Cors from 'micro-cors';

const cors = Cors({ allowMethods: ['POST', 'OPTIONS'] });

// Simple API key check - set VERIFY_API_KEY in Vercel (or change to your auth)
const EXPECTED_API_KEY = process.env.VERIFY_API_KEY;

// Basic helper to validate body
const validatePayload = (body) => {
  if (!body) return 'Empty body';
  if (!body.to) return 'Missing "to"';
  if (!body.subject) return 'Missing "subject"';
  if (!body.html && !body.text) return 'Missing "html" or "text"';
  return null;
};

async function sendMail({ to, subject, html, text, from }) {
  // Create transporter. For Gmail, use 'service: "gmail"' with app password.
  // For production, prefer a transactional email provider with API (SendGrid, Mailgun).
  const transporter = nodemailer.createTransport({
    service: process.env.MAIL_SERVICE || 'gmail',
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS
    }
  });

  const info = await transporter.sendMail({
    from: from || process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject,
    html,
    text
  });

  return info;
}

export default cors(async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.json = { success: false, error: 'Method Not Allowed' };
    res.end(JSON.stringify({ success: false, error: 'Method Not Allowed' }));
    return;
  }

  // Basic API key header check to avoid open relay
  const apiKey = req.headers['x-api-key'] || req.query.apiKey;
  if (!EXPECTED_API_KEY || apiKey !== EXPECTED_API_KEY) {
    res.statusCode = 401;
    res.end(JSON.stringify({ success: false, error: 'Unauthorized' }));
    return;
  }

  let body = '';
  try {
    // Vercel passes JSON body already parsed in some runtimes; to be safe:
    if (req.body) body = req.body;
    else {
      // parse raw
      body = await new Promise((resolve, reject) => {
        let data = '';
        req.on('data', chunk => data += chunk);
        req.on('end', () => resolve(JSON.parse(data || '{}')));
        req.on('error', reject);
      });
    }
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ success: false, error: 'Invalid JSON' }));
    return;
  }

  const validationError = validatePayload(body);
  if (validationError) {
    res.statusCode = 400;
    res.end(JSON.stringify({ success: false, error: validationError }));
    return;
  }

  try {
    const info = await sendMail(body);
    res.statusCode = 200;
    res.end(JSON.stringify({ success: true, info }));
  } catch (err) {
    console.error('Mail send error:', err);
    res.statusCode = 500;
    res.end(JSON.stringify({ success: false, error: 'Failed to send email', details: err.message }));
  }
});
