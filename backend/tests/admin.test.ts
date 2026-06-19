import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import request from 'supertest';
import { createApp } from '../src/app';
import { generateToken } from '../src/middleware/auth';
import db from '../src/db';

const app = createApp();

const adminToken = generateToken({ userId: 1, username: 'admin', role: 'admin' });
const execToken = generateToken({ userId: 2, username: 'executor', role: 'executor' });
const supToken = generateToken({ userId: 4, username: 'supervisor', role: 'supervisor' });

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('admin routes - access control', () => {
  it('should reject without token', async () => {
    const res = await request(app).get('/api/admin/projects');
    expect(res.status).toBe(401);
  });

  it('should reject executor', async () => {
    const res = await request(app)
      .get('/api/admin/projects')
      .set('Authorization', `Bearer ${execToken}`);
    expect(res.status).toBe(403);
  });

  it('should reject supervisor', async () => {
    const res = await request(app)
      .get('/api/admin/projects')
      .set('Authorization', `Bearer ${supToken}`);
    expect(res.status).toBe(403);
  });
});

describe('admin /projects', () => {
  it('GET /projects returns paginated list', async () => {
    const res = await request(app)
      .get('/api/admin/projects?page=1&pageSize=2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBe(2);
    expect(res.body.total).toBe(5);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(2);
  });

  it('GET /projects supports keyword search', async () => {
    const res = await request(app)
      .get('/api/admin/projects?keyword=P001')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBe(1);
    expect(res.body.list[0].code).toBe('P001');
  });

  it('POST /projects validates required fields', async () => {
    const res = await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Only Name' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('项目名称和编码不能为空');
  });

  it('POST /projects creates a project', async () => {
    const res = await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '新项目', code: 'P_NEW_1' });
    expect(res.status).toBe(200);
    expect(res.body.id).toBeDefined();
    expect(res.body.code).toBe('P_NEW_1');
  });

  it('POST /projects rejects duplicate codes', async () => {
    await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dup1', code: 'P_DUP' });
    const res = await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dup2', code: 'P_DUP' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('项目编码已存在');
  });

  it('PUT /projects/:id updates a project', async () => {
    const created = await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'ToUpdate', code: 'P_UP' });
    const res = await request(app)
      .put(`/api/admin/projects/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Updated', code: 'P_UP_2' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('DELETE /projects/:id deletes a project', async () => {
    const created = await request(app)
      .post('/api/admin/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'ToDelete', code: 'P_DEL' });
    const res = await request(app)
      .delete(`/api/admin/projects/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

describe('admin /floors', () => {
  it('GET /floors filters by projectId', async () => {
    const res = await request(app)
      .get('/api/admin/floors?projectId=2&page=1&pageSize=20')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBeGreaterThan(0);
    res.body.list.forEach((f: any) => expect(f.project_id).toBe(2));
  });

  it('POST /floors creates a floor', async () => {
    const res = await request(app)
      .post('/api/admin/floors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ project_id: 2, name: '新楼层', code: 'F_NEW' });
    expect(res.status).toBe(200);
    expect(res.body.id).toBeDefined();
  });

  it('POST /floors rejects duplicate code within same project', async () => {
    await request(app)
      .post('/api/admin/floors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ project_id: 2, name: 'Dup', code: 'F_DUP' });
    const res = await request(app)
      .post('/api/admin/floors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ project_id: 2, name: 'Dup2', code: 'F_DUP' });
    expect(res.status).toBe(400);
  });

  it('PUT and DELETE /floors/:id', async () => {
    const created = await request(app)
      .post('/api/admin/floors')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ project_id: 2, name: 'tmp', code: 'F_TMP' });
    const updateRes = await request(app)
      .put(`/api/admin/floors/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ project_id: 2, name: 'tmp2', code: 'F_TMP2' });
    expect(updateRes.status).toBe(200);
    const delRes = await request(app)
      .delete(`/api/admin/floors/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});

describe('admin /areas', () => {
  it('GET /areas filters by floorId', async () => {
    const res = await request(app)
      .get('/api/admin/areas?floorId=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((a: any) => expect(a.floor_id).toBe(1));
  });

  it('POST /areas creates an area, conflict returns 400', async () => {
    const ok = await request(app)
      .post('/api/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor_id: 1, name: 'NewArea', code: 'AX01' });
    expect(ok.status).toBe(200);
    const conflict = await request(app)
      .post('/api/admin/areas')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ floor_id: 1, name: 'NewArea2', code: 'AX01' });
    expect(conflict.status).toBe(400);
  });
});

describe('admin /hazard-types', () => {
  it('GET /hazard-types with parentId=null returns parents', async () => {
    const res = await request(app)
      .get('/api/admin/hazard-types?parentId=null')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    res.body.list.forEach((h: any) => expect(h.parent_id).toBeNull());
  });

  it('GET /hazard-types with numeric parentId returns children', async () => {
    const res = await request(app)
      .get('/api/admin/hazard-types?parentId=1')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBeGreaterThan(0);
    res.body.list.forEach((h: any) => expect(h.parent_id).toBe(1));
  });

  it('POST and PUT and DELETE /hazard-types', async () => {
    const created = await request(app)
      .post('/api/admin/hazard-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parent_id: null, name: '新类', code: 'HTNEW' });
    expect(created.status).toBe(200);
    const upd = await request(app)
      .put(`/api/admin/hazard-types/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parent_id: null, name: '更新类', code: 'HTNEW2' });
    expect(upd.status).toBe(200);
    const del = await request(app)
      .delete(`/api/admin/hazard-types/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
  });
});

describe('admin /groups', () => {
  it('lists groups with keyword filter', async () => {
    const res = await request(app)
      .get(`/api/admin/groups?keyword=${encodeURIComponent('土建')}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.list.length).toBeGreaterThan(0);
  });

  it('creates / updates / deletes group', async () => {
    const created = await request(app)
      .post('/api/admin/groups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '测试组', leader: '测试组长', phone: '13900000000' });
    expect(created.status).toBe(200);
    const upd = await request(app)
      .put(`/api/admin/groups/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '测试组2', leader: '组长2', phone: '13900000001' });
    expect(upd.status).toBe(200);
    const del = await request(app)
      .delete(`/api/admin/groups/${created.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
  });
});

describe('admin /deadline-rules', () => {
  it('GET /deadline-rules returns seeded rules', async () => {
    const res = await request(app)
      .get('/api/admin/deadline-rules')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.list)).toBe(true);
    expect(res.body.list.length).toBeGreaterThanOrEqual(5);
  });

  it('POST validates required fields', async () => {
    const res = await request(app)
      .post('/api/admin/deadline-rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ hazard_type_parent_id: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('隐患分类和默认天数不能为空');
  });

  it('POST creates and rejects duplicate', async () => {
    // create new parent first to avoid colliding with seeded rule
    const created = await request(app)
      .post('/api/admin/hazard-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parent_id: null, name: '父类规则', code: 'HT_RULE' });
    const ruleRes = await request(app)
      .post('/api/admin/deadline-rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ hazard_type_parent_id: created.body.id, default_days: 5 });
    expect(ruleRes.status).toBe(200);

    const dup = await request(app)
      .post('/api/admin/deadline-rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ hazard_type_parent_id: created.body.id, default_days: 6 });
    expect(dup.status).toBe(400);
    expect(dup.body.error).toBe('该隐患分类的规则已存在');
  });

  it('PUT validates default_days', async () => {
    const res = await request(app)
      .put('/api/admin/deadline-rules/1')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('默认天数不能为空');
  });

  it('PUT updates default_days', async () => {
    const res = await request(app)
      .put('/api/admin/deadline-rules/1')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ default_days: 14 });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('DELETE removes rule', async () => {
    const created = await request(app)
      .post('/api/admin/hazard-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parent_id: null, name: '删除规则父类', code: 'HT_RULE_DEL' });
    const rule = await request(app)
      .post('/api/admin/deadline-rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ hazard_type_parent_id: created.body.id, default_days: 4 });
    const del = await request(app)
      .delete(`/api/admin/deadline-rules/${rule.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(200);
  });
});
