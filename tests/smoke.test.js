const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_SQLITE_PATH = ':memory:';

const request = require('supertest');
const app = require('../server/app');
const { sequelize } = require('../server/models');

test.before(async () => {
  await sequelize.sync({ force: true });
});

test.after(async () => {
  await sequelize.close();
});

test('health endpoint returns ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('register -> login -> create group -> add expense -> balances', async () => {
  const agent = request.agent(app);

  const alice = await agent.post('/api/auth/register').send({
    name: 'Alice', email: 'alice@example.com', password: 'Password1',
  });
  assert.equal(alice.status, 201);
  const aliceToken = alice.body.accessToken;
  const aliceId = alice.body.user.id;

  const bob = await request(app).post('/api/auth/register').send({
    name: 'Bob', email: 'bob@example.com', password: 'Password1',
  });
  const bobToken = bob.body.accessToken;
  const bobId = bob.body.user.id;

  const group = await agent.post('/api/sync/groups')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({ action: 'create', name: 'Trip' });
  assert.equal(group.status, 201);
  const gid = group.body.group.id;
  const code = group.body.group.inviteCode;

  const join = await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ action: 'join', inviteCode: code });
  assert.equal(join.status, 201);

  const expense = await agent.post('/api/expenses')
    .set('Authorization', `Bearer ${aliceToken}`)
    .send({
      groupId: gid,
      amount: 100,
      description: 'Dinner',
      splitMode: 'equal',
      splits: [
        { userId: aliceId, amount: 50 },
        { userId: bobId, amount: 50 },
      ],
    });
  assert.equal(expense.status, 201);

  const balances = await agent.get(`/api/expenses/${gid}/balances`)
    .set('Authorization', `Bearer ${aliceToken}`);
  assert.equal(balances.status, 200);
  const byId = Object.fromEntries(balances.body.balances.map(b => [b.userId, b.balance]));
  assert.equal(byId[aliceId], 50);
  assert.equal(byId[bobId], -50);
});

test('sync is idempotent by clientId', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Carol', email: 'carol@example.com', password: 'Password1',
  });
  const token = reg.body.accessToken;

  const g = await request(app).post('/api/sync/groups')
    .set('Authorization', `Bearer ${token}`)
    .send({ action: 'create', name: 'Solo' });
  const gid = g.body.group.id;

  const op = {
    clientId: 'fixed-client-id-1',
    groupId: gid,
    type: 'expense',
    amount: 25,
    description: 'Coffee',
    splits: [{ userId: reg.body.user.id, amount: 25 }],
  };

  const first = await request(app).post('/api/sync')
    .set('Authorization', `Bearer ${token}`)
    .send({ push: [op] });
  assert.equal(first.status, 200);
  assert.equal(first.body.accepted.length, 1);

  const second = await request(app).post('/api/sync')
    .set('Authorization', `Bearer ${token}`)
    .send({ push: [op] });
  assert.equal(second.body.accepted.length, 1);
  assert.equal(second.body.accepted[0].serverId, first.body.accepted[0].serverId);
});
