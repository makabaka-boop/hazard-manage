import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import request from 'supertest';
import { createApp } from '../src/app';
import db from '../src/db';

const app = createApp();

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('POST /api/auth/login', () => {
  it('should login successfully with admin credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'admin123' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({
      username: 'admin',
      role: 'admin',
      name: '系统管理员',
    });
  });

  it('should login successfully with executor credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'executor', password: 'exec123' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('executor');
  });

  it('should login successfully with supervisor credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'supervisor', password: 'super123' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('supervisor');
  });

  it('should return 400 when username is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'admin123' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('用户名和密码不能为空');
  });

  it('should return 400 when password is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin' });

    expect(res.status).toBe(400);
  });

  it('should return 400 when both fields are missing', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
  });

  it('should return 401 when the user does not exist', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nonexistent', password: 'anything' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('用户名或密码错误');
  });

  it('should return 401 when password is wrong', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('用户名或密码错误');
  });
});

describe('GET /api/health', () => {
  it('should return ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
  });
});
