import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { validate, validateEmail } from '../api/research-survey.js';
import { QUESTIONS, SURVEY_VERSION } from '../public/research-schema.js';

const valid = {
  ...Object.fromEntries(QUESTIONS.map(question => [question.id, question.text ? '' : question.multiple ? [question.options[0]] : question.options[0]])),
  devices: ['Смартфон', 'Ноутбук'], transfer: ['Облачное хранилище'],
  frequency: 'Несколько раз в неделю',
};

test('опрос принимает только известные варианты в закрытых вопросах', () => {
  assert.deepEqual(validate(valid), valid);
  assert.equal(validate({ ...valid, devices: ['Смартфон', 'Смартфон'] }), null);
  assert.equal(validate({ ...valid, interest: '<script>' }), null);
  assert.equal(validate({ ...valid, email: 'address@example.com' }), null);
  assert.equal(validate({ ...valid, devices: [] }), null);
});

test('12 вопросов: закрытые обязательны, свободные можно оставить пустыми', () => {
  assert.equal(QUESTIONS.length, 12);
  for (const question of QUESTIONS) {
    const answers = { ...valid };
    delete answers[question.id];
    assert.equal(validate(answers), null);
    if (!question.text) assert.equal(validate({ ...valid, [question.id]: 'Произвольный ответ' }), null);
  }
  assert.equal(validateEmail('  Person@Example.com  '), 'person@example.com');
  for (const value of [null, '', 'person', 'a@b', 'a b@example.com', 'a@example..com', 'a\n@example.com', 'a'.repeat(255) + '@example.com']) assert.equal(validateEmail(value), null);
});

test('не больше трёх вариантов и отдельный выбор «нет» проверяются сервером', () => {
  for (const id of ['features', 'appearance']) {
    const question = QUESTIONS.find(item => item.id === id);
    assert.ok(validate({ ...valid, [id]: question.options.slice(0, 3) }));
    assert.equal(validate({ ...valid, [id]: question.options.slice(0, 4) }), null);
  }
  for (const question of QUESTIONS.filter(item => item.exclusive)) {
    assert.ok(validate({ ...valid, [question.id]: [question.exclusive] }));
    assert.equal(validate({ ...valid, [question.id]: [question.options[0], question.exclusive] }), null);
  }
});

test('свободные ответы ограничены длиной и обрезают пробелы', () => {
  assert.equal(validate({ ...valid, suggestions: '  Удобно  ' }).suggestions, 'Удобно');
  assert.ok(validate({ ...valid, associations: 'я'.repeat(500) }));
  assert.equal(validate({ ...valid, associations: 'я'.repeat(501) }), null);
  assert.equal(validate({ ...valid, suggestions: [] }), null);
});

function response() {
  return { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(data) { this.data = data; return this; } };
}

test('выгрузка запрещена без секрета, даже если страница публична', async () => {
  const res = response();
  await handler({ method: 'POST', headers: { host: 'nexa-link.ru', 'x-forwarded-for': '192.0.2.7' }, body: { action: 'export' } }, res);
  assert.equal(res.code, 403);
  assert.equal(res.data.rows, undefined);
});

test('отклоняет запрос с другого сайта и неполный ответ', async () => {
  const req = { method: 'POST', headers: { host: 'nexa-link.ru', origin: 'https://example.org' }, body: { answers: valid, surveyVersion: SURVEY_VERSION } };
  let res = response();
  await handler(req, res);
  assert.equal(res.code, 403);
  res = response();
  await handler({ ...req, headers: { host: 'nexa-link.ru' }, body: { surveyVersion: SURVEY_VERSION, answers: { ...valid, devices: [] } } }, res);
  assert.equal(res.code, 400);
});

test('без почты или явного согласия запись запрещена', async () => {
  for (const extra of [{}, { email: 'person@example.com' }, { email: 'person@example.com', privacyAccepted: 'true' }, { email: 'invalid', privacyAccepted: true }]) {
    const res = response();
    await handler({ method: 'POST', headers: { host: 'nexa-link.ru' }, body: { surveyVersion: SURVEY_VERSION, answers: valid, ...extra } }, res);
    assert.equal(res.code, 400);
    assert.equal(res.data.error, 'contact');
  }
});

test('сохраняет почту, согласие и все ответы; сбой базы не выдаёт успех', async t => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.SUPABASE_URL = 'https://survey.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'survey-test-key';
  let saved;
  let failureCode = null;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname;
    if (path.includes('/rpc/')) return new Response('true', { headers: { 'content-type': 'application/json' } });
    assert.equal(path, '/rest/v1/research_survey');
    assert.equal(options.method, 'POST');
    saved = JSON.parse(options.body);
    return failureCode ? new Response(JSON.stringify({ code: failureCode }), { status: failureCode === '23505' ? 409 : 503, headers: { 'content-type': 'application/json' } }) : new Response(null, { status: 201 });
  });
  t.mock.method(console, 'error', () => {});
  try {
    const req = { method: 'POST', headers: { host: 'nexa-link.ru', 'x-forwarded-for': '192.0.2.16' }, body: { surveyVersion: SURVEY_VERSION, answers: valid, email: ' Person@Example.com ', privacyAccepted: true } };
    let res = response();
    await handler(req, res);
    assert.equal(res.code, 200);
    assert.deepEqual(saved.answers, valid);
    assert.equal(saved.email, 'person@example.com');
    assert.equal(saved.survey_version, SURVEY_VERSION);
    assert.ok(Number.isFinite(Date.parse(saved.consent_at)));
    failureCode = '23505';
    res = response();
    await handler(req, res);
    assert.equal(res.code, 409);
    assert.equal(res.data.error, 'already_submitted');
    assert.equal(res.data.ok, undefined);
    failureCode = 'test_storage';
    res = response();
    await handler(req, res);
    assert.equal(res.code, 503);
    assert.equal(res.data.ok, undefined);
  } finally {
    for (const [name, value] of [['SUPABASE_URL', previous.url], ['SUPABASE_SERVICE_ROLE_KEY', previous.key]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('общая сеть допускает 300 анкет в час, затем срабатывает защита', async t => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.SUPABASE_URL = 'https://survey.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'survey-test-key';
  let inserted = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    // Для проверки настоящего запасного счётчика RPC недоступен.
    if (new URL(url).pathname.includes('/rpc/')) return new Response('{}', { status: 503 });
    inserted++;
    return new Response(null, { status: 201 });
  });
  try {
    for (let i = 0; i < 301; i++) {
      const res = response();
      await handler({ method: 'POST', headers: { host: 'nexa-link.ru', 'x-forwarded-for': '192.0.2.200' }, body: { surveyVersion: SURVEY_VERSION, answers: valid, email: `person${i}@example.com`, privacyAccepted: true } }, res);
      assert.equal(res.code, i < 300 ? 200 : 429);
    }
    assert.equal(inserted, 300);
  } finally {
    for (const [name, value] of [['SUPABASE_URL', previous.url], ['SUPABASE_SERVICE_ROLE_KEY', previous.key]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
