import { createClient } from '@supabase/supabase-js';
import { allow, clientKey } from './_lib/rate-limit.js';
import { adminGate } from './_lib/admin.js';
import { QUESTIONS, SURVEY_VERSION, answerError } from '../public/research-schema.js';

export function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (Object.keys(input).sort().join(',') !== QUESTIONS.map(question => question.id).sort().join(',')) return null;
  if (QUESTIONS.some(question => answerError(question, input[question.id]))) return null;
  return Object.fromEntries(QUESTIONS.map(question => [question.id, question.text ? input[question.id].trim() : input[question.id]]));
}

export function validateEmail(input) {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(email) ? email : null;
}

function admin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return null; } })() : req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body) || Buffer.byteLength(JSON.stringify(body), 'utf8') > 8192) return res.status(400).json({ error: 'input' });
  const sb = admin();
  if (body.action === 'export') {
    const gate = await adminGate(req, 'research-survey');
    if (gate) return res.status(gate.code).json({ error: gate.error });
    if (!sb) return res.status(503).json({ error: 'not_configured' });
    const { data, error } = await sb.from('research_survey').select('created_at,answers,survey_version').order('created_at', { ascending: false }).limit(5000);
    if (error) { console.error('research-survey', error.code || 'db'); return res.status(503).json({ error: 'storage' }); }
    return res.status(200).json({ rows: data });
  }
  const origin = req.headers.origin;
  if (origin) {
    let sameOrigin = false;
    try { sameOrigin = new URL(origin).host === req.headers.host; } catch {}
    if (!sameOrigin) return res.status(403).json({ error: 'origin' });
  }
  if (body.website) return res.status(200).json({ ok: true }); // Скрытое поле ловит часть ботов.
  if (body.surveyVersion !== SURVEY_VERSION) return res.status(400).json({ error: 'version' });
  const answers = validate(body.answers);
  if (!answers) return res.status(400).json({ error: 'answers' });
  const email = validateEmail(body.email);
  if (!email || body.privacyAccepted !== true) return res.status(400).json({ error: 'contact' });
  if (!sb) return res.status(503).json({ error: 'not_configured' });
  const who = clientKey(req);
  // Общий Wi-Fi не должен мешать группе пройти опрос. Новые ключи не наследуют старый лимит.
  if (!(await allow([[`survey:submit:v2:${who}`, 300, 3600], ['survey:submit:v2:all', 10000, 86400]]))) return res.status(429).json({ error: 'limit' });
  const { error } = await sb.from('research_survey').insert({ answers, email, survey_version: SURVEY_VERSION, consent_at: new Date().toISOString() });
  if (error?.code === '23505') return res.status(409).json({ error: 'already_submitted' });
  if (error) { console.error('research-survey', error.code || 'db'); return res.status(503).json({ error: 'storage' }); }
  return res.status(200).json({ ok: true });
}
