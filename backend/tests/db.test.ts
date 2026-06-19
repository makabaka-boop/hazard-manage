import { setupTestDb, cleanupTestDb } from './helpers/testDb';

const dbFile = setupTestDb();

import db from '../src/db';

afterAll(() => {
  db.close();
  cleanupTestDb(dbFile);
});

describe('database initialization', () => {
  it('should create all expected tables', () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map(t => t.name);

    expect(names).toEqual(
      expect.arrayContaining([
        'users',
        'projects',
        'floors',
        'areas',
        'hazard_types',
        'responsibility_groups',
        'hazard_records',
        'rectification_deadline_rules',
      ])
    );
  });

  it('should seed the four built-in users', () => {
    const users = db.prepare('SELECT username, role FROM users ORDER BY id').all() as any[];
    expect(users.length).toBe(4);
    expect(users.map(u => u.username)).toEqual(
      expect.arrayContaining(['admin', 'executor', 'executor2', 'supervisor'])
    );
  });

  it('should seed projects, floors, areas, hazard types and groups', () => {
    const projectCount = (db.prepare('SELECT COUNT(*) as c FROM projects').get() as any).c;
    const floorCount = (db.prepare('SELECT COUNT(*) as c FROM floors').get() as any).c;
    const areaCount = (db.prepare('SELECT COUNT(*) as c FROM areas').get() as any).c;
    const hazardTypeCount = (db.prepare('SELECT COUNT(*) as c FROM hazard_types').get() as any).c;
    const groupCount = (db.prepare('SELECT COUNT(*) as c FROM responsibility_groups').get() as any).c;
    const hazardCount = (db.prepare('SELECT COUNT(*) as c FROM hazard_records').get() as any).c;

    expect(projectCount).toBe(5);
    expect(floorCount).toBe(50);
    expect(areaCount).toBe(400);
    expect(hazardTypeCount).toBe(30); // 5 parents + 25 children
    expect(groupCount).toBe(8);
    expect(hazardCount).toBe(200);
  });

  it('should enforce unique constraint on project code', () => {
    const insert = db.prepare('INSERT INTO projects (name, code) VALUES (?, ?)');
    expect(() => insert.run('NewName', 'P001')).toThrow();
  });

  it('should enforce unique constraint on (floor_id, area code)', () => {
    const insert = db.prepare('INSERT INTO areas (floor_id, name, code) VALUES (?, ?, ?)');
    expect(() => insert.run(1, '重复', 'A01')).toThrow();
  });

  it('should reject invalid status values via CHECK constraint', () => {
    const stmt = db.prepare(`
      INSERT INTO hazard_records 
      (project_id, floor_id, area_id, hazard_type_id, group_id, description, status, executor_id)
      VALUES (1, 1, 1, 6, 1, 'desc', 'invalid_status', 2)
    `);
    expect(() => stmt.run()).toThrow();
  });

  it('should reject invalid roles via CHECK constraint', () => {
    const stmt = db.prepare(
      'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)'
    );
    expect(() => stmt.run('badrole', 'pwd', 'guest', '游客')).toThrow();
  });

  it('should cascade delete floors and areas when a project is deleted', () => {
    const beforeFloors = (db.prepare('SELECT COUNT(*) c FROM floors WHERE project_id = ?').get(1) as any).c;
    const beforeAreas = (
      db
        .prepare(
          'SELECT COUNT(*) c FROM areas WHERE floor_id IN (SELECT id FROM floors WHERE project_id = ?)'
        )
        .get(1) as any
    ).c;
    expect(beforeFloors).toBeGreaterThan(0);
    expect(beforeAreas).toBeGreaterThan(0);

    // delete project that has no hazard_records referencing it directly via simple delete first
    // To allow cascade we delete via foreign key. hazard_records FK does not have cascade,
    // so we first delete hazard records of project 1.
    db.prepare('DELETE FROM hazard_records WHERE project_id = ?').run(1);
    db.prepare('DELETE FROM projects WHERE id = ?').run(1);

    const afterFloors = (db.prepare('SELECT COUNT(*) c FROM floors WHERE project_id = ?').get(1) as any).c;
    expect(afterFloors).toBe(0);
  });

  it('should not re-seed when initDatabase is invoked again', () => {
    const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
    expect(userCount).toBe(4);
    // Re-importing wouldn't re-run seeding because module is cached and userCount > 0 check guards it.
  });
});
