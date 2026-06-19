import { describe, it, expect, beforeEach, vi } from 'vitest';
import { authApi, adminApi, executorApi, supervisorApi, commonApi } from '../src/services/api';

function mockFetch(json: any, ok = true, status = 200, blob = false) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    json: vi.fn().mockResolvedValue(json),
    blob: vi.fn().mockResolvedValue(new Blob(['x'])),
    headers: new Headers(),
  });
}

describe('api request layer', () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as any).location;
    (window as any).location = { hash: '' };
  });

  describe('authApi.login', () => {
    it('POSTs JSON body and returns parsed response', async () => {
      const mock = mockFetch({ token: 'abc', user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' } });
      vi.stubGlobal('fetch', mock);

      const res = await authApi.login('admin', 'admin123');
      expect(res.token).toBe('abc');
      expect(res.user.role).toBe('admin');

      expect(mock).toHaveBeenCalledTimes(1);
      const [url, init] = mock.mock.calls[0];
      expect(url).toBe('/api/auth/login');
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(JSON.parse(init.body)).toEqual({ username: 'admin', password: 'admin123' });
      // no auth header should be set when token absent
      expect(init.headers['Authorization']).toBeUndefined();
    });

    it('throws Error with backend message when ok=false', async () => {
      const mock = mockFetch({ error: '用户名或密码错误' }, false, 401);
      vi.stubGlobal('fetch', mock);

      await expect(authApi.login('admin', 'bad')).rejects.toThrow('用户名或密码错误');
    });

    it('redirects to /login on 401 and clears storage', async () => {
      localStorage.setItem('token', 't');
      localStorage.setItem('user', '{}');
      const mock = mockFetch({ error: 'unauthorized' }, false, 401);
      vi.stubGlobal('fetch', mock);

      await expect(authApi.login('a', 'b')).rejects.toThrow();
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('user')).toBeNull();
      expect(window.location.hash).toBe('#/login');
    });

    it('falls back to "请求失败" if response body cannot be parsed', async () => {
      const mock = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: vi.fn().mockRejectedValue(new Error('parse fail')),
        blob: vi.fn(),
      });
      vi.stubGlobal('fetch', mock);
      await expect(authApi.login('a', 'b')).rejects.toThrow('请求失败');
    });
  });

  describe('Authorization header', () => {
    it('attaches Bearer token when stored', async () => {
      localStorage.setItem('token', 'my-token');
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 20 });
      vi.stubGlobal('fetch', mock);

      await adminApi.getProjects(1, 20, 'foo');

      const [url, init] = mock.mock.calls[0];
      expect(url).toContain('/api/admin/projects?page=1&pageSize=20&keyword=foo');
      expect(init.headers['Authorization']).toBe('Bearer my-token');
    });
  });

  describe('adminApi cascading endpoints', () => {
    it('builds correct URLs for floors / areas with optional parents', async () => {
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 20 });
      vi.stubGlobal('fetch', mock);
      await adminApi.getFloors(2, 1, 10, 'k');
      expect(mock.mock.calls[0][0]).toBe('/api/admin/floors?projectId=2&page=1&pageSize=10&keyword=k');
      await adminApi.getFloors();
      expect(mock.mock.calls[1][0]).toBe('/api/admin/floors?projectId=&page=1&pageSize=20&keyword=');
    });

    it('uses parentId=null literal for top-level hazard types', async () => {
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 20 });
      vi.stubGlobal('fetch', mock);
      await adminApi.getHazardTypes(null);
      expect(mock.mock.calls[0][0]).toContain('parentId=null');
      await adminApi.getHazardTypes(7);
      expect(mock.mock.calls[1][0]).toContain('parentId=7');
    });

    it('encodes keyword query', async () => {
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 20 });
      vi.stubGlobal('fetch', mock);
      await adminApi.getProjects(1, 20, '北 区');
      expect(mock.mock.calls[0][0]).toContain('keyword=' + encodeURIComponent('北 区'));
    });
  });

  describe('mutations', () => {
    it('createProject sends JSON body', async () => {
      const mock = mockFetch({ id: 9, name: 'n', code: 'c' });
      vi.stubGlobal('fetch', mock);
      const res = await adminApi.createProject({ name: 'n', code: 'c' });
      expect(res.id).toBe(9);
      const [, init] = mock.mock.calls[0];
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual({ name: 'n', code: 'c' });
    });

    it('updateProject sends PUT', async () => {
      const mock = mockFetch({ success: true });
      vi.stubGlobal('fetch', mock);
      await adminApi.updateProject(3, { name: 'n2', code: 'c2' });
      const [url, init] = mock.mock.calls[0];
      expect(url).toBe('/api/admin/projects/3');
      expect(init.method).toBe('PUT');
    });

    it('deleteProject sends DELETE', async () => {
      const mock = mockFetch({ success: true });
      vi.stubGlobal('fetch', mock);
      await adminApi.deleteProject(7);
      const [url, init] = mock.mock.calls[0];
      expect(url).toBe('/api/admin/projects/7');
      expect(init.method).toBe('DELETE');
    });
  });

  describe('executorApi & supervisorApi & commonApi', () => {
    it('getHazards with FilterParams skips empty/undefined values', async () => {
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 20 });
      vi.stubGlobal('fetch', mock);
      await executorApi.getHazards({
        projectId: 2,
        floorId: undefined,
        areaId: 0 as any,
        keyword: '',
        status: 'pending',
        page: 2,
      });
      const url = mock.mock.calls[0][0] as string;
      expect(url).toContain('projectId=2');
      expect(url).toContain('status=pending');
      expect(url).toContain('page=2');
      expect(url).not.toContain('floorId=');
      expect(url).not.toContain('keyword=');
    });

    it('exportHazards returns blob', async () => {
      const mock = mockFetch({}, true, 200);
      vi.stubGlobal('fetch', mock);
      const result = await executorApi.exportHazards({ status: 'pending' });
      expect(result).toBeInstanceOf(Blob);
    });

    it('supervisorApi.reviewHazard PUTs review payload', async () => {
      const mock = mockFetch({ success: true });
      vi.stubGlobal('fetch', mock);
      await supervisorApi.reviewHazard(5, { review_comment: 'ok', pass: true });
      const [url, init] = mock.mock.calls[0];
      expect(url).toBe('/api/supervisor/hazards/5/review');
      expect(init.method).toBe('PUT');
      expect(JSON.parse(init.body)).toEqual({ review_comment: 'ok', pass: true });
    });

    it('commonApi.getAllHazardTypes encodes parentId=null when omitted', async () => {
      const mock = mockFetch([]);
      vi.stubGlobal('fetch', mock);
      await commonApi.getAllHazardTypes();
      expect(mock.mock.calls[0][0]).toContain('parentId=null');
      await commonApi.getAllHazardTypes(2);
      expect(mock.mock.calls[1][0]).toContain('parentId=2');
    });

    it('commonApi.getVirtualHazards composes pagination + filters', async () => {
      const mock = mockFetch({ list: [], total: 0, page: 1, pageSize: 50 });
      vi.stubGlobal('fetch', mock);
      await commonApi.getVirtualHazards({ page: 3, pageSize: 50, status: 'closed' });
      const url = mock.mock.calls[0][0] as string;
      expect(url).toContain('page=3');
      expect(url).toContain('pageSize=50');
      expect(url).toContain('status=closed');
    });
  });
});
