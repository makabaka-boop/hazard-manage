import express, { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { authMiddleware, roleMiddleware, generateToken } from '../src/middleware/auth';

function buildApp() {
  const app = express();
  app.use(express.json());

  app.get('/protected', authMiddleware, (req, res) => {
    res.json({ user: (req as any).user });
  });

  app.get(
    '/admin-only',
    authMiddleware,
    roleMiddleware(['admin']),
    (req, res) => res.json({ ok: true })
  );

  app.get(
    '/executor-or-admin',
    authMiddleware,
    roleMiddleware(['executor', 'admin']),
    (req, res) => res.json({ ok: true })
  );

  app.get(
    '/role-only-no-auth',
    (req: Request, _res: Response, next: NextFunction) => {
      // simulate missing user attached
      next();
    },
    roleMiddleware(['admin']),
    (req, res) => res.json({ ok: true })
  );

  return app;
}

describe('generateToken', () => {
  it('should generate a verifiable JWT', () => {
    const token = generateToken({ userId: 1, username: 'admin', role: 'admin' });
    expect(typeof token).toBe('string');
    const decoded = jwt.decode(token) as any;
    expect(decoded.userId).toBe(1);
    expect(decoded.username).toBe('admin');
    expect(decoded.role).toBe('admin');
    expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
});

describe('authMiddleware', () => {
  const app = buildApp();

  it('should reject when no Authorization header is present', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('未提供认证令牌');
  });

  it('should reject when header does not start with Bearer', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Token xyz');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('未提供认证令牌');
  });

  it('should reject malformed tokens', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer this-is-not-a-valid-jwt');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('认证令牌无效或已过期');
  });

  it('should reject tokens signed with a wrong secret', async () => {
    const badToken = jwt.sign(
      { userId: 1, username: 'admin', role: 'admin' },
      'wrong-secret'
    );
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${badToken}`);
    expect(res.status).toBe(401);
  });

  it('should reject expired tokens', async () => {
    const expiredToken = jwt.sign(
      { userId: 1, username: 'admin', role: 'admin' },
      'construction-hazard-secret-key-2024',
      { expiresIn: -10 }
    );
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('认证令牌无效或已过期');
  });

  it('should populate req.user when token is valid', async () => {
    const token = generateToken({ userId: 7, username: 'admin', role: 'admin' });
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      userId: 7,
      username: 'admin',
      role: 'admin',
    });
  });
});

describe('roleMiddleware', () => {
  const app = buildApp();

  it('should allow user whose role is in the allowed list', async () => {
    const token = generateToken({ userId: 1, username: 'admin', role: 'admin' });
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('should reject when role does not match', async () => {
    const token = generateToken({ userId: 1, username: 'sup', role: 'supervisor' });
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('权限不足');
  });

  it('should accept any role within allowed list', async () => {
    const tokenA = generateToken({ userId: 1, username: 'a', role: 'admin' });
    const tokenE = generateToken({ userId: 2, username: 'e', role: 'executor' });
    const tokenS = generateToken({ userId: 3, username: 's', role: 'supervisor' });

    const ra = await request(app)
      .get('/executor-or-admin')
      .set('Authorization', `Bearer ${tokenA}`);
    const re = await request(app)
      .get('/executor-or-admin')
      .set('Authorization', `Bearer ${tokenE}`);
    const rs = await request(app)
      .get('/executor-or-admin')
      .set('Authorization', `Bearer ${tokenS}`);

    expect(ra.status).toBe(200);
    expect(re.status).toBe(200);
    expect(rs.status).toBe(403);
  });

  it('should reject when no user is attached', async () => {
    const res = await request(app).get('/role-only-no-auth');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('权限不足');
  });
});
