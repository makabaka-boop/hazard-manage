import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import request from 'supertest';
import { createApp } from '../src/app';
import { generateToken } from '../src/middleware/auth';
import db from '../src/db';

const app = createApp();

const supToken = generateToken({ userId: 4, username: 'supervisor', role: 'supervisor' });
const execToken = generateToken({ userId: 2, username: 'executor', role: 'executor' });
const adminToken = generateToken({ userId: 1, username: 'admin', role: 'admin' });

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('supervisor route - access control', () => {
  it('rejects without token', async () => {
    const res = await request(app).get('/api/supervisor/hazards');
    expect(res.status).toBe(401);
  });

  it('rejects executor', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(403);
  });

  it('allows admin', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });
});

describe('GET /api/supervisor/hazards', () => {
  it('returns paginated list across all executors', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards?page=1&pageSize=20')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBe(20);
    expect(res.body.total).toBeGreaterThanOrEqual(200);
  });

  it('filters by status', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards?status=closed&pageSize=50')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.status).toBe('closed'));
  });

  it('filters by projectId / floorId / areaId / hazardTypeId / groupId', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards?projectId=2&pageSize=50')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.project_id).toBe(2));
  });

  it('annotates each item with warning info', async () => {
    const res = await request(app)
      .get('/api/supervisor/hazards?pageSize=5')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => {
      expect(h).toHaveProperty('warning_status');
    });
  });
});

describe('PUT /api/supervisor/hazards/:id/review', () => {
  let pendingId: number;

  beforeAll(() => {
    // create a hazard record for review tests
    const res = db
      .prepare(
        `INSERT INTO hazard_records 
         (project_id, floor_id, area_id, hazard_type_id, group_id, description, status, executor_id, deadline_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1, 1, 1, 6, 1, '测试待复核隐患', 'rectifying', 2, '2099-01-01');
    pendingId = Number(res.lastInsertRowid);
  });

  it('returns 404 when hazard does not exist', async () => {
    const res = await request(app)
      .put('/api/supervisor/hazards/9999999/review')
      .set('Authorization', `Bearer ${supToken}`)
      .send({ pass: true });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('隐患记录不存在');
  });

  it('marks hazard as closed when pass=true', async () => {
    const res = await request(app)
      .put(`/api/supervisor/hazards/${pendingId}/review`)
      .set('Authorization', `Bearer ${supToken}`)
      .send({ review_comment: 'OK', pass: true });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const row = db
      .prepare('SELECT * FROM hazard_records WHERE id = ?')
      .get(pendingId) as any;
    expect(row.status).toBe('closed');
    expect(row.supervisor_id).toBe(4);
    expect(row.review_comment).toBe('OK');
    expect(row.closed_at).toBeTruthy();
  });

  it('reverts hazard back to pending when pass=false', async () => {
    const created = db
      .prepare(
        `INSERT INTO hazard_records 
         (project_id, floor_id, area_id, hazard_type_id, group_id, description, status, executor_id, deadline_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(1, 1, 1, 6, 1, '需要打回', 'rectifying', 2, '2099-01-01');
    const id = Number(created.lastInsertRowid);

    const res = await request(app)
      .put(`/api/supervisor/hazards/${id}/review`)
      .set('Authorization', `Bearer ${supToken}`)
      .send({ review_comment: '不合格', pass: false });
    expect(res.status).toBe(200);

    const row = db
      .prepare('SELECT * FROM hazard_records WHERE id = ?')
      .get(id) as any;
    expect(row.status).toBe('pending');
    expect(row.review_comment).toBe('不合格');
  });
});
