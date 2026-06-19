import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import request from 'supertest';
import { createApp } from '../src/app';
import { generateToken } from '../src/middleware/auth';
import db from '../src/db';

const app = createApp();

// executor with userId=2 (the seeded "executor" user) — that user has hazard records assigned to them
const execToken = generateToken({ userId: 2, username: 'executor', role: 'executor' });
const otherExecToken = generateToken({ userId: 3, username: 'executor2', role: 'executor' });
const supToken = generateToken({ userId: 4, username: 'supervisor', role: 'supervisor' });
const adminToken = generateToken({ userId: 1, username: 'admin', role: 'admin' });

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('executor route - access control', () => {
  it('rejects without token', async () => {
    const res = await request(app).get('/api/executor/hazards');
    expect(res.status).toBe(401);
  });

  it('rejects supervisor', async () => {
    const res = await request(app)
      .get('/api/executor/hazards')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(403);
  });

  it('allows admin (admin is in roleMiddleware allowed list)', async () => {
    const res = await request(app)
      .get('/api/executor/hazards')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
  });
});

describe('GET /api/executor/hazards', () => {
  it('returns paginated list scoped to current executor', async () => {
    const res = await request(app)
      .get('/api/executor/hazards?page=1&pageSize=10')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBeLessThanOrEqual(10);
    res.body.list.forEach((h: any) => expect(h.executor_id).toBe(2));
    expect(res.body.total).toBeGreaterThan(0);
  });

  it('returns empty for executor with no hazards', async () => {
    // user 1 (admin) has no hazards assigned as executor in seed (all hazards belong to ids 2 and 3)
    const tok = generateToken({ userId: 999, username: 'noone', role: 'executor' });
    const res = await request(app)
      .get('/api/executor/hazards')
      .set('Authorization', `Bearer ${tok}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.list).toEqual([]);
  });

  it('filters by status', async () => {
    const res = await request(app)
      .get('/api/executor/hazards?status=pending&page=1&pageSize=50')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.status).toBe('pending'));
  });

  it('filters by warningStatus=closed for closed records', async () => {
    const res = await request(app)
      .get('/api/executor/hazards?warningStatus=closed&page=1&pageSize=50')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.warning_status).toBe('closed'));
  });

  it('returns warning info on each item', async () => {
    const res = await request(app)
      .get('/api/executor/hazards?page=1&pageSize=5')
      .set('Authorization', `Bearer ${execToken}`);
    res.body.list.forEach((h: any) => {
      expect(h).toHaveProperty('warning_status');
      expect(h).toHaveProperty('is_overdue');
      expect(h).toHaveProperty('overdue_days');
    });
  });
});

describe('POST /api/executor/hazards', () => {
  it('rejects when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/executor/hazards')
      .set('Authorization', `Bearer ${execToken}`)
      .send({ description: 'only desc' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('必填项不能为空');
  });

  it('creates a hazard record bound to current user', async () => {
    const res = await request(app)
      .post('/api/executor/hazards')
      .set('Authorization', `Bearer ${execToken}`)
      .send({
        project_id: 2,
        floor_id: 11,
        area_id: 81,
        hazard_type_id: 6,
        group_id: 1,
        description: '新建隐患描述',
        deadline_date: '2099-01-01',
      });
    expect(res.status).toBe(200);
    expect(res.body.id).toBeDefined();

    const row = db
      .prepare('SELECT * FROM hazard_records WHERE id = ?')
      .get(res.body.id) as any;
    expect(row.executor_id).toBe(2);
    expect(row.status).toBe('pending');
    expect(row.deadline_date).toBe('2099-01-01');
  });
});

describe('PUT /api/executor/hazards/:id/rectify', () => {
  let hazardId: number;
  beforeAll(async () => {
    const res = await request(app)
      .post('/api/executor/hazards')
      .set('Authorization', `Bearer ${execToken}`)
      .send({
        project_id: 2,
        floor_id: 11,
        area_id: 81,
        hazard_type_id: 6,
        group_id: 1,
        description: '待整改隐患',
      });
    hazardId = res.body.id;
  });

  it('rejects when rectification_desc is missing', async () => {
    const res = await request(app)
      .put(`/api/executor/hazards/${hazardId}/rectify`)
      .set('Authorization', `Bearer ${execToken}`)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('整改说明不能为空');
  });

  it('returns 404 when hazard is not owned by current executor', async () => {
    const res = await request(app)
      .put(`/api/executor/hazards/${hazardId}/rectify`)
      .set('Authorization', `Bearer ${otherExecToken}`)
      .send({ rectification_desc: '试图整改' });
    expect(res.status).toBe(404);
  });

  it('updates hazard record to rectifying when valid', async () => {
    const res = await request(app)
      .put(`/api/executor/hazards/${hazardId}/rectify`)
      .set('Authorization', `Bearer ${execToken}`)
      .send({ rectification_desc: '已整改', rectification_photos: '' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const row = db
      .prepare('SELECT * FROM hazard_records WHERE id = ?')
      .get(hazardId) as any;
    expect(row.status).toBe('rectifying');
    expect(row.rectification_desc).toBe('已整改');
    expect(row.rectified_at).toBeTruthy();
  });
});

describe('GET /api/executor/hazards/export', () => {
  it('returns an Excel file with the right MIME type', async () => {
    const res = await request(app)
      .get('/api/executor/hazards/export')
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
    expect(res.headers['content-disposition']).toContain('hazard_records.xlsx');
    // first 2 bytes of an xlsx file are PK (zip header)
    const body = res.body as Buffer;
    expect(body.length).toBeGreaterThan(0);
    expect(body[0]).toBe(0x50);
    expect(body[1]).toBe(0x4b);
  });
});
