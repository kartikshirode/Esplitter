const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_SQLITE_PATH = ':memory:';

const { validateSplits, equalSplit, percentageSplit, toCents } = require('../server/lib/splits');
const request = require('supertest');
const app = require('../server/app');
const { sequelize } = require('../server/models');

test.before(async () => { await sequelize.sync({ force: true }); });
test.after(async () => { await sequelize.close(); });

test('equalSplit: $10 / 3 sums to exactly $10', () => {
  const splits = equalSplit(10, ['a', 'b', 'c']);
  const sum = splits.reduce((a, s) => a + toCents(s.amount), 0);
  assert.equal(sum, 1000);
  assert.deepEqual(splits.map(s => s.amount), [3.34, 3.33, 3.33]);
});

test('equalSplit: $100 / 7 sums to exactly $100', () => {
  const splits = equalSplit(100, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  const sum = splits.reduce((a, s) => a + toCents(s.amount), 0);
  assert.equal(sum, 10000);
});

test('percentageSplit: sums to amount even with odd percentages', () => {
  const splits = percentageSplit(100, [
    { userId: 'a', percentage: 33.33 },
    { userId: 'b', percentage: 33.33 },
    { userId: 'c', percentage: 33.34 },
  ]);
  const sum = splits.reduce((a, s) => a + toCents(s.amount), 0);
  assert.equal(sum, 10000);
});

test('validateSplits: rejects mismatched sum', () => {
  const err = validateSplits([{ userId: 'a', amount: 5 }, { userId: 'b', amount: 3 }], 100);
  assert.match(err, /splits sum/);
});

test('validateSplits: rejects duplicate user', () => {
  const err = validateSplits([{ userId: 'a', amount: 5 }, { userId: 'a', amount: 5 }], 10);
  assert.match(err, /duplicate/);
});

test('validateSplits: tolerates rounding within $0.01 per split', () => {
  const err = validateSplits([
    { userId: 'a', amount: 3.34 },
    { userId: 'b', amount: 3.33 },
    { userId: 'c', amount: 3.33 },
  ], 10);
  assert.equal(err, null);
});

test('API rejects expense whose splits do not sum to amount', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Dana', email: 'dana@example.com', password: 'Password1',
  });
  const token = reg.body.accessToken;
  const uid = reg.body.user.id;

  const g = await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${token}`)
    .send({ action: 'create', name: 'Dana-group' });
  const gid = g.body.group.id;

  const res = await request(app).post('/api/expenses')
    .set('Authorization', `Bearer ${token}`)
    .send({
      groupId: gid,
      amount: 100,
      description: 'bad split',
      splits: [{ userId: uid, amount: 7 }],
    });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /splits sum/);
});

test('API rejects expense whose split user is not a member', async () => {
  const admin = await request(app).post('/api/auth/register').send({
    name: 'Erin', email: 'erin@example.com', password: 'Password1',
  });
  const outsider = await request(app).post('/api/auth/register').send({
    name: 'Frank', email: 'frank@example.com', password: 'Password1',
  });

  const g = await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${admin.body.accessToken}`)
    .send({ action: 'create', name: 'Erin-group' });
  const gid = g.body.group.id;

  const res = await request(app).post('/api/expenses')
    .set('Authorization', `Bearer ${admin.body.accessToken}`)
    .send({
      groupId: gid,
      amount: 10,
      description: 'hostile',
      splits: [{ userId: outsider.body.user.id, amount: 10 }],
    });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /not.*member/i);
});

test('Balances use integer-cent math and reconcile exactly', async () => {
  const r1 = await request(app).post('/api/auth/register').send({
    name: 'G1', email: 'g1@example.com', password: 'Password1',
  });
  const r2 = await request(app).post('/api/auth/register').send({
    name: 'G2', email: 'g2@example.com', password: 'Password1',
  });
  const r3 = await request(app).post('/api/auth/register').send({
    name: 'G3', email: 'g3@example.com', password: 'Password1',
  });

  const g = await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${r1.body.accessToken}`)
    .send({ action: 'create', name: 'reconcile' });
  const gid = g.body.group.id;
  const code = g.body.group.inviteCode;

  await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${r2.body.accessToken}`).send({ action: 'join', inviteCode: code });
  await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${r3.body.accessToken}`).send({ action: 'join', inviteCode: code });

  await request(app).post('/api/expenses')
    .set('Authorization', `Bearer ${r1.body.accessToken}`)
    .send({
      groupId: gid,
      amount: 10,
      description: 'thirds',
      splits: [
        { userId: r1.body.user.id, amount: 3.34 },
        { userId: r2.body.user.id, amount: 3.33 },
        { userId: r3.body.user.id, amount: 3.33 },
      ],
    });

  const bal = await request(app).get(`/api/expenses/${gid}/balances`)
    .set('Authorization', `Bearer ${r1.body.accessToken}`);
  const sum = bal.body.balances.reduce((a, b) => a + Math.round(b.balance * 100), 0);
  assert.equal(sum, 0);
});
