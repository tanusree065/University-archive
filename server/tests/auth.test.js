const request = require('supertest');
const app = require('../app');
const { connectTestDB, clearTestDB, closeTestDB } = require('./setup');

describe('Auth Routes (/api/auth)', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  describe('POST /api/auth/register', () => {
    it('registers a new student and returns a JWT token', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@uni.edu',
        password: 'password123',
        role: 'student',
        department: 'Computer Science'
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user).toMatchObject({
        name: 'Alice Student',
        email: 'alice@uni.edu',
        role: 'student',
        department: 'Computer Science'
      });
    });

    it('registers a new teacher', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Dr. Smith',
        email: 'smith@uni.edu',
        password: 'password123',
        role: 'teacher',
        department: 'Computer Science'
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('teacher');
    });

    it('rejects duplicate email registration with 400', async () => {
      const payload = {
        name: 'Alice Student',
        email: 'dup@uni.edu',
        password: 'password123',
        role: 'student'
      };
      await request(app).post('/api/auth/register').send(payload);
      const res = await request(app).post('/api/auth/register').send(payload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('rejects invalid email or short password with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Bob',
        email: 'not-an-email',
        password: '123'
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@uni.edu',
        password: 'password123',
        role: 'student',
        department: 'Computer Science'
      });
    });

    it('logs in with valid credentials and returns a JWT token', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@uni.edu',
        password: 'password123'
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('alice@uni.edu');
    });

    it('rejects wrong password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@uni.edu',
        password: 'wrongpassword'
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects non-existent user with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'nobody@uni.edu',
        password: 'password123'
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });
});
