import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import request from 'supertest';
import { createApp } from '../src/app';
import { generateToken } from '../src/middleware/auth';
import db from '../src/db';

const app = createApp();

const execToken = generateToken({ userId: 2, username: 'executor', role: 'executor' });
const adminToken = generateToken({ userId: 1, username: 'admin', role: 'admin' });
const supToken = generateToken({ userId: 4, username: 'supervisor', role: 'supervisor' });

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('common route - access control', () => {
  it('rejects without token', async () => {
    const res = await request(app).get('/api/common/projects/all');
    expect(res.status).toBe(401);
  });

  it('accepts any authenticated role', async () => {
    for (const tok of [adminToken, execToken, supToken]) {
      const res = await request(app)
        .get('/api/common/projects/all')
        .set('Authorization', `Bearer ${tok}`);
      expect(res.status).toBe(200);
    }
  });
});

describe('common cascading lookup endpoints', () => {
  it('GET /projects/all returns array', async () => {
    const res = await request(app)
      .get('/api/common/projects/all')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(5);
  });

  it('GET /floors/all requires projectId and filters', async () => {
    const res = await request(app)
      .get('/api/common/floors/all?projectId=1')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    res.body.forEach((f: any) => expect(f.project_id).toBe(1));
  });

  it('GET /areas/all by floorId', async () => {
    const res = await request(app)
      .get('/api/common/areas/all?floorId=1')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.forEach((a: any) => expect(a.floor_id).toBe(1));
  });

  it('GET /hazard-types/all returns parents when parentId omitted', async () => {
    const res = await request(app)
      .get('/api/common/hazard-types/all')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(5);
    res.body.forEach((h: any) => expect(h.parent_id).toBeNull());
  });

  it('GET /hazard-types/all returns children when parentId is numeric', async () => {
    const res = await request(app)
      .get('/api/common/hazard-types/all?parentId=1')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.forEach((h: any) => expect(h.parent_id).toBe(1));
  });

  it('GET /hazard-types/all parentId=null returns parents', async () => {
    const res = await request(app)
      .get('/api/common/hazard-types/all?parentId=null')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.forEach((h: any) => expect(h.parent_id).toBeNull());
  });

  it('GET /groups/all', async () => {
    const res = await request(app)
      .get('/api/common/groups/all')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(8);
  });

  it('GET /deadline-rules/all', async () => {
    const res = await request(app)
      .get('/api/common/deadline-rules/all')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe('GET /api/common/hazards/virtual', () => {
  it('returns paginated list with parent type names', async () => {
    const res = await request(app)
      .get('/api/common/hazards/virtual?page=1&pageSize=10')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBeLessThanOrEqual(10);
    expect(res.body.total).toBeGreaterThan(0);
    res.body.list.forEach((h: any) => {
      expect(h).toHaveProperty('hazard_type_parent_name');
      expect(h).toHaveProperty('warning_status');
    });
  });

  it('honors filters', async () => {
    const res = await request(app)
      .get('/api/common/hazards/virtual?projectId=2&pageSize=50')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.project_id).toBe(2));
  });
});

describe('GET /api/common/hazards/export', () => {
  it('returns Excel binary', async () => {
    const res = await request(app)
      .get('/api/common/hazards/export?status=pending')
      .set('Authorization', `Bearer ${execToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const data: Buffer[] = [];
        res.on('data', chunk => data.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(data)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const body = res.body as Buffer;
    expect(body[0]).toBe(0x50);
    expect(body[1]).toBe(0x4b);
  });
});
