const request = require('supertest');
const { createApp } = require('./app');
const { createDatabase } = require('./database');

describe('production order API', () => {
  let db;
  let app;
  let agent;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    app = createApp({
      db,
      now: () => new Date('2026-12-16T12:00:00.000Z'),
      authConfig: {
        username: 'test-admin',
        password: 'test-password',
        secret: 'test-secret-with-at-least-32-characters',
      },
    });
    agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username: 'test-admin', password: 'test-password' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    db.close();
  });

  test('creates an order with Pending status', async () => {
    const response = await agent
      .post('/api/orders')
      .send({ productName: 'Widget A', quantity: 24, dueDate: '2027-01-15' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: 1,
      productName: 'Widget A',
      quantity: 24,
      status: 'Pending',
      dueDate: '2027-01-15',
      priorityScore: 14,
      priorityBand: 'Normal',
      priorityReasons: ['Due in 30 days', '24 units'],
    });
  });

  test('rejects a non-positive quantity', async () => {
    const response = await agent
      .post('/api/orders')
      .send({ productName: 'Widget A', quantity: 0, dueDate: '2027-01-15' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/quantity/i);
    expect((await agent.get('/api/orders')).body).toHaveLength(0);
  });

  test('rejects an impossible due date', async () => {
    const response = await agent
      .post('/api/orders')
      .send({ productName: 'Widget A', quantity: 1, dueDate: '2027-02-30' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/due date/i);
  });

  test('updates an existing order status', async () => {
    const created = await agent
      .post('/api/orders')
      .send({ productName: 'Widget A', quantity: 3, dueDate: '2027-01-15' });

    const response = await agent
      .patch(`/api/orders/${created.body.id}`)
      .send({ status: 'In Progress' });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('In Progress');
  });

  test('marks completed orders as not needing a priority score', async () => {
    const created = await agent
      .post('/api/orders')
      .send({ productName: 'Widget A', quantity: 3, dueDate: '2027-01-15' });

    const response = await agent
      .patch(`/api/orders/${created.body.id}`)
      .send({ status: 'Completed' });

    expect(response.status).toBe(200);
    expect(response.body.priorityScore).toBeNull();
    expect(response.body.priorityBand).toBe('N/A');
  });

  test('rejects order access without a valid login', async () => {
    const response = await request(app).get('/api/orders');

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/authentication required/i);
  });

  test('sets an HttpOnly JWT cookie after valid login', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: 'test-admin', password: 'test-password' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ username: 'test-admin', expiresIn: 28800 });
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Strict/i);
  });

  test('clears the session cookie on logout', async () => {
    const response = await agent.post('/api/auth/logout');
    const protectedResponse = await agent.get('/api/orders');

    expect(response.status).toBe(204);
    expect(protectedResponse.status).toBe(401);
  });

  test('rejects invalid login credentials', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: 'test-admin', password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/invalid username or password/i);
  });

  test('returns a clear rate-limit error after too many login attempts', async () => {
    let response;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'test-admin', password: 'wrong-password' });
    }

    expect(response.status).toBe(429);
    expect(response.body.error).toMatch(/too many login attempts/i);
  });

  test('returns a useful error for malformed JSON', async () => {
    const response = await agent
      .post('/api/orders')
      .set('Content-Type', 'application/json')
      .send('{"productName":');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/valid json/i);
  });

  test('rejects request bodies larger than the configured limit', async () => {
    const response = await agent
      .post('/api/orders')
      .set('Content-Type', 'application/json')
      .send(`{"productName":"${'x'.repeat(11 * 1024)}"}`);

    expect(response.status).toBe(413);
    expect(response.body.error).toMatch(/too large/i);
  });

  test('logs internal database errors and returns a generic server message', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(db, 'prepare').mockImplementation(() => {
      throw new Error('internal database details');
    });

    const response = await agent.get('/api/orders');

    expect(response.status).toBe(500);
    expect(response.body.error).toBe('An unexpected server error occurred.');
    expect(JSON.stringify(response.body)).not.toContain('internal database details');
    expect(logError).toHaveBeenCalled();
  });
});
