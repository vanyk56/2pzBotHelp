import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findType, validateAnswers } from '../src/form.js';

const application = findType('clan');
const caller = findType('caller');
const media = findType('media');
const moderator = findType('moderator');
const warn = findType('warn');
const report = findType('report');

const answersFrom = (type, values) =>
  type.fields.map((field) => ({ id: field.id, label: field.label, value: values[field.id] ?? '' }));

const problemLabels = (type, values) => validateAnswers(answersFrom(type, values), type).map((p) => p.label);

test('анкета на участие из одних единиц отклоняется (как в скриншоте)', () => {
  const values = { name: '1', hours: '1', age: '1', daily_online: '1', goal: '1', about: '1' };
  const labels = problemLabels(application, values);
  assert.ok(labels.includes('Сколько вам лет?'));
  assert.ok(labels.includes('Почему хотите присоединиться?'));
  assert.ok(labels.includes('Расскажите о себе. (статы вашего пк и тд)'));
});

test('нормальные ответы анкеты из реальных заявок проходят', () => {
  const values = {
    name: 'Иван',
    hours: '4к в общем',
    age: '16 годиков',
    daily_online: '6+',
    goal: 'Попробовать себя не в соло игре',
    about: 'Ртх 4060 16 ОЗУ проц не помню, веселый тип даю импакты в команде, готов помогать',
    steam: '76561198000000000',
    telegram: '@ivan_gamer',
  };
  assert.deepEqual(validateAnswers(answersFrom(application, values), application), []);
});

test('имя обязательно и должно быть не короче 2 символов', () => {
  assert.ok(problemLabels(application, { name: '' }).includes('Ваше имя'));
  assert.ok(problemLabels(application, { name: 'А' }).includes('Ваше имя'));
  assert.equal(problemLabels(application, { name: 'Иван' }).includes('Ваше имя'), false);
});

test('короткий средний онлайн вроде «8» не блокируется', () => {
  assert.equal(problemLabels(application, { daily_online: '8' }).includes('Ваш суточный средний онлайн?'), false);
  assert.equal(problemLabels(application, { hours: '4' }).includes('Сколько у вас часов?'), false);
});

test('возраст в заявке на участие вне диапазона 10–90 отклоняется', () => {
  assert.ok(problemLabels(application, { age: '5' }).includes('Сколько вам лет?'));
  assert.ok(problemLabels(application, { age: '120' }).includes('Сколько вам лет?'));
});

test('коллер младше 16 лет отклоняется, 16 и больше проходит', () => {
  assert.ok(problemLabels(caller, { name: 'Иван', age: '15', hours: '100' }).includes('Сколько вам лет?'));
  assert.equal(problemLabels(caller, { name: 'Иван', age: '16', hours: '100' }).length, 0);
});

test('медиа без ссылки на канал отклоняется, со ссылкой проходит', () => {
  const base = { name: 'Иван', content: 'стримы и нарезки по игре' };
  assert.ok(problemLabels(media, { ...base, channel: 'мой канал' }).includes('Ссылка на ваш канал'));
  assert.equal(problemLabels(media, { ...base, channel: 'youtube.com/@mychannel' }).length, 0);
});

test('вторая ссылка у медиа необязательна, но если заполнена, должна быть ссылкой', () => {
  const base = { name: 'Иван', channel: 'https://twitch.tv/x', content: 'стримы и нарезки по игре' };
  assert.equal(problemLabels(media, { ...base, extra_link: '' }).length, 0);
  assert.ok(problemLabels(media, { ...base, extra_link: 'просто текст' }).includes('Вторая ссылка (необязательно)'));
});

test('заявка на участие: Steam принимает 17 цифр, ссылку на профиль или ник, Telegram — @username или t.me', () => {
  const values = (steam, telegram) => ({
    name: 'Иван',
    hours: '100',
    age: '18',
    daily_online: '4',
    goal: 'Играть в команде и помогать',
    about: 'Пк рыжий с видеокартой, играю давно',
    steam,
    telegram,
  });
  const applicationSteamProblem = (steam, telegram = '@ivan_gamer') =>
    problemLabels(application, values(steam, telegram)).includes('Steam ID или ссылка на профиль');
  const applicationTelegramProblem = (telegram) =>
    problemLabels(application, values('76561198000000000', telegram)).includes('Telegram');

  assert.equal(applicationSteamProblem('76561198000000000'), false);
  assert.equal(applicationSteamProblem('https://steamcommunity.com/id/ivan'), false);
  assert.equal(applicationSteamProblem('ivan_gamer'), false);
  assert.equal(applicationSteamProblem('!!'), true);

  assert.equal(applicationTelegramProblem('@ivan_gamer'), false);
  assert.equal(applicationTelegramProblem('t.me/ivan_gamer'), false);
  assert.equal(applicationTelegramProblem('@a'), true);
});

test('модератор с одними единицами отклоняется по опыту и мотивации', () => {
  const labels = problemLabels(moderator, { name: 'Иван', age: '20', hours: '500', mod_experience: '1', why: '1' });
  assert.ok(labels.includes('Опыт модерации (где и сколько)'));
  assert.ok(labels.includes('Почему хотите стать модератором?'));
});

test('анкета обжалования варна валидируется корректно', () => {
  assert.ok(warn);
  assert.equal(warn.id, 'warn');
  assert.equal(warn.fields.length, 4);

  const invalid = { name: '', warn_date: '', warn_reason: '1', appeal_reason: '1' };
  const labels = problemLabels(warn, invalid);
  assert.ok(labels.includes('Ваше имя'));
  assert.ok(labels.includes('Когда вам был выдан варн?'));
  assert.ok(labels.includes('За что вам был выдан варн?'));
  assert.ok(labels.includes('Почему вы считаете, что его нужно снять?'));

  const valid = {
    name: 'Иван',
    warn_date: 'Вчера в 18:00',
    warn_reason: 'Флуд в голосовом канале во время рейда',
    appeal_reason: 'Я полностью осознал свою ошибку, извинился перед участниками и обещаю больше не нарушать регламент.',
  };
  assert.deepEqual(validateAnswers(answersFrom(warn, valid), warn), []);
});

test('анкета жалобы на участника валидируется корректно', () => {
  assert.ok(report);
  assert.equal(report.id, 'report');
  assert.equal(report.fields.length, 5);

  const invalid = { name: '', target: '', violation_date: '', reason: '1' };
  const labels = problemLabels(report, invalid);
  assert.ok(labels.includes('Ваше имя / ник'));
  assert.ok(labels.includes('Ник или Discord нарушителя'));
  assert.ok(labels.includes('Когда это произошло?'));
  assert.ok(labels.includes('Что произошло? (суть нарушения)'));
  assert.equal(labels.includes('Доказательства (ссылки на фото/видео)'), false);

  const validWithoutEvidence = {
    name: 'Иван',
    target: 'Gamer123',
    violation_date: 'Сегодня в 19:00',
    reason: 'Тимкилл на базе и воровство ресурсов из общего сундука',
    evidence: '',
  };
  assert.deepEqual(validateAnswers(answersFrom(report, validWithoutEvidence), report), []);

  const validWithEvidence = {
    ...validWithoutEvidence,
    evidence: 'https://youtu.be/xyz123',
  };
  assert.deepEqual(validateAnswers(answersFrom(report, validWithEvidence), report), []);
});
