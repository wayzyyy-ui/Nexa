// Сводка ответов для диплома без почт. Секрет хранится только в окружении.
import { QUESTIONS, SURVEY_VERSION } from '../public/research-schema.js';
const secret = process.env.NEXA_ADMIN_SECRET;
if (!secret) { console.error('Нужна переменная NEXA_ADMIN_SECRET.'); process.exit(2); }
const origin = (process.env.NEXA_SURVEY_URL || 'https://nexa-link.ru').replace(/\/$/, '');
const response = await fetch(`${origin}/api/research-survey`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-nexa-admin': secret },
  body: JSON.stringify({ action: 'export' }), signal: AbortSignal.timeout(20000),
});
if (!response.ok) { console.error(`Не удалось получить ответы: HTTP ${response.status}.`); process.exit(1); }
const { rows } = await response.json();
const currentRows = rows.filter(row => row.survey_version === SURVEY_VERSION);
console.log(`Ответов на текущий опрос: ${currentRows.length}. Прежних анкет: ${rows.length - currentRows.length}.`);
for (const question of QUESTIONS) {
  const counts = new Map();
  const answered = currentRows.filter(row => row.answers?.[question.id] != null && row.answers[question.id] !== '');
  if (question.text) {
    console.log(`\n${question.title} (свободных ответов: ${answered.length}; просмотр — в закрытой таблице базы)`);
    continue;
  }
  for (const row of answered) for (const value of (question.multiple ? row.answers[question.id] : [row.answers[question.id]])) counts.set(value, (counts.get(value) || 0) + 1);
  console.log(`\n${question.title} (ответов: ${answered.length}):`);
  for (const [value, count] of [...counts].sort((a, b) => b[1] - a[1])) console.log(`  ${value}: ${count} (${Math.round(count / answered.length * 100) || 0}%)`);
}
