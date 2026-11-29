import { QUESTIONS, SURVEY_VERSION, answerError } from './research-schema.js';
import { playOpening } from './research-boot.js';

const form = document.querySelector('#research-form');
const startForm = document.querySelector('#start-form');
const email = document.querySelector('#email');
const consent = document.querySelector('#privacy');
const status = document.querySelector('#status');
const button = document.querySelector('#send');
const questions = document.querySelector('#questions');
const screens = [...document.querySelectorAll('.screen')];
const controls = new Map();
let submitting = false;
let completed = false;

// Новые посетители видят тёмный макет, знакомые с NEXA — свою сохранённую тему.
try { if (localStorage.getItem('nexa-theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch {}

const deviceIcons = [
  '<rect x="7" y="2" width="10" height="20" rx="3"/><path d="M10.5 5h3"/>',
  '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 7h4"/>',
  '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M2 21h20"/>',
  '<rect x="7" y="7" width="10" height="10" rx="3"/><path d="M10 7V2h4v5m-4 10v5h4v-5"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M7 12h.1m4.9 0h.1m4.9 0h.1"/>',
];
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function triangle() {
  const wrapper = element('span');
  wrapper.innerHTML = '<svg class="triangle-key" viewBox="0 0 32 32" aria-hidden="true"><path d="M14.3 4.5a2 2 0 0 1 3.4 0l12 21a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z"/><path class="tick" d="m10 19 4 4 8-8"/></svg>';
  return wrapper.firstElementChild;
}
function showScreen(id, focus = true) {
  for (const screen of screens) {
    screen.hidden = screen.id !== id;
    screen.classList.remove('is-entering');
  }
  const current = document.getElementById(id);
  current.classList.add('is-entering');
  document.querySelector('#page-label').hidden = id !== 'survey';
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (focus) current.querySelector('h1').focus({ preventScroll: true });
}
function valueOf(question) {
  const data = new FormData(form);
  return question.multiple ? data.getAll(question.id) : data.get(question.id) ?? '';
}
function checkQuestion(question, show = false) {
  const entry = controls.get(question.id);
  const error = answerError(question, valueOf(question));
  entry.inputs[0].setCustomValidity(error);
  if (show || entry.fieldset.classList.contains('has-error')) {
    entry.error.textContent = error;
    entry.fieldset.classList.toggle('has-error', Boolean(error));
    for (const input of entry.inputs) input.setAttribute('aria-invalid', String(Boolean(error)));
  }
  return !error;
}

for (const [index, question] of QUESTIONS.entries()) {
  const fieldset = element('fieldset', 'question panel');
  fieldset.id = 'question-' + question.id;
  const legend = element('legend', 'question-title', (index + 1) + '. ' + question.title);
  legend.id = question.id + '-title';
  const body = element('div', 'question-body');
  const error = element('p', 'question-error');
  error.id = question.id + '-error';
  error.setAttribute('aria-live', 'polite');
  fieldset.append(legend);
  if (question.about) {
    const about = element('aside', 'about');
    about.append(element('h2', '', 'О приложении'), element('p', '', 'NEXA — приложение для объединения устройств разных брендов. Оно позволяет передавать файлы, пользоваться общим хранилищем и просматривать состояние подключённых устройств в одном месте.'));
    // Описание расположено перед восьмым вопросом, как на макете.
    const block = element('section', 'panel about-panel');
    block.append(about);
    questions.append(block);
  }
  const inputs = [];
  if (question.text) {
    const textarea = element('textarea');
    textarea.name = question.id;
    textarea.maxLength = question.maxLength;
    textarea.placeholder = 'Короткий свободный ответ (необязательно)';
    textarea.setAttribute('aria-labelledby', legend.id);
    textarea.setAttribute('aria-describedby', error.id);
    inputs.push(textarea);
    const answer = element('div', question.logos ? 'answer-with-logos' : '');
    answer.append(textarea);
    if (question.logos) {
      const logos = element('div', 'logo-examples');
      for (const [src, alt, className] of [
        ['/research-logo-outline.svg', 'Контурный логотип NEXA', 'logo-example'],
        ['/research-logo-fold.svg', 'Логотип NEXA в виде складки', 'logo-example'],
      ]) {
        const tile = element('div', className);
        const img = element('img');
        img.src = src;
        img.alt = alt;
        tile.append(img);
        logos.append(tile);
      }
      answer.append(logos);
    }
    body.append(answer);
  } else {
    const hint = element('p', 'question-hint', question.max ? 'Выберите до трёх вариантов.' : question.multiple ? 'Можно выбрать несколько.' : 'Выберите один вариант.');
    hint.id = question.id + '-hint';
    body.append(hint);
    const choices = element('div', question.layout === 'devices' ? 'choices device-choices' : 'choices');
    for (const [optionIndex, option] of question.options.entries()) {
      const label = element('label', question.layout === 'devices' ? 'choice device-choice' : 'choice');
      const input = element('input');
      input.type = question.multiple ? 'checkbox' : 'radio';
      input.name = question.id;
      input.value = option;
      input.required = !question.multiple;
      input.setAttribute('aria-describedby', hint.id + ' ' + error.id);
      inputs.push(input);
      label.append(input);
      if (question.layout === 'devices') {
        const icon = element('span');
        icon.innerHTML = '<svg class="device-icon" viewBox="0 0 24 24" aria-hidden="true">' + deviceIcons[optionIndex] + '</svg>';
        label.append(icon.firstElementChild, element('span', 'device-label', option), element('span', 'choice-mark device-check'));
      } else {
        const mark = question.max ? triangle() : element('span', 'choice-mark ' + (question.multiple ? 'square' : 'radio'));
        mark.setAttribute('aria-hidden', 'true');
        label.append(mark, element('span', '', option));
      }
      choices.append(label);
    }
    body.append(choices);
  }
  body.append(error);
  fieldset.append(body);
  controls.set(question.id, { fieldset, inputs, error });
  fieldset.addEventListener('change', event => {
    // «Нет» не сочетается с остальными ответами в этом же вопросе.
    if (question.exclusive && event.target.checked) {
      for (const input of inputs) {
        if (event.target.value === question.exclusive && input !== event.target) input.checked = false;
        else if (event.target.value !== question.exclusive && input.value === question.exclusive) input.checked = false;
      }
    }
    checkQuestion(question, true);
  });
  if (question.text) fieldset.addEventListener('input', () => checkQuestion(question, true));
  questions.append(fieldset);
  checkQuestion(question);
}

email.addEventListener('input', () => email.setCustomValidity(''));
startForm.addEventListener('submit', event => {
  event.preventDefault();
  email.value = email.value.trim();
  if (!/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(email.value)) email.setCustomValidity('Введите почту, например name@example.com.');
  if (!startForm.reportValidity()) return;
  showScreen('survey');
});
form.addEventListener('invalid', event => {
  const question = QUESTIONS.find(item => item.id === event.target.name);
  if (question) checkQuestion(question, true);
}, true);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting || completed) return;
  if (!startForm.checkValidity()) {
    showScreen('welcome');
    startForm.reportValidity();
    return;
  }
  for (const question of QUESTIONS) checkQuestion(question, true);
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const answers = Object.fromEntries(QUESTIONS.map(question => [question.id, question.text ? valueOf(question).trim() : valueOf(question)]));
  submitting = true;
  button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  status.textContent = 'Отправляем ответы…';
  try {
    const response = await fetch('/api/research-survey', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ surveyVersion: SURVEY_VERSION, website: data.get('website'), email: email.value, privacyAccepted: consent.checked, answers }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(response.status === 409 ? 'С этой почтой вы уже прошли опрос. Повторная отправка не нужна.' : response.status === 429 ? 'Слишком много попыток. Попробуйте позже.' : 'Не удалось сохранить ответы. Попробуйте ещё раз.');
    const result = await response.json();
    if (result.ok !== true) throw new Error('Не удалось подтвердить сохранение. Попробуйте ещё раз.');
    completed = true;
    showScreen('thanks');
  } catch (error) {
    status.textContent = error.name === 'TimeoutError' ? 'Сервер долго не отвечает. Ответы остались в форме — попробуйте ещё раз.' : error instanceof TypeError ? 'Нет связи с сервером. Ответы остались в форме — попробуйте ещё раз.' : error.message;
    status.focus();
  } finally {
    submitting = false;
    button.disabled = false;
    form.removeAttribute('aria-busy');
  }
});
startForm.querySelector('button').disabled = false;
playOpening();
