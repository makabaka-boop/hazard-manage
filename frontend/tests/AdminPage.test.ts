import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminPage } from '../src/pages/AdminPage';

function setupContainer(): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
  await new Promise(resolve => setTimeout(resolve, 0));
}

function mockFetchSequence(responses: any[]) {
  let i = 0;
  const fn = vi.fn().mockImplementation(async () => {
    const r = responses[Math.min(i, responses.length - 1)];
    i += 1;
    return {
      ok: r.ok ?? true,
      status: r.status ?? 200,
      json: vi.fn().mockResolvedValue(r.json),
      blob: vi.fn().mockResolvedValue(new Blob(['x'])),
    };
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 1, username: 'admin', role: 'admin', name: '系统管理员' }));
  localStorage.setItem('token', 'fake-token');
  delete (window as any).location;
  (window as any).location = { hash: '' };
});

describe('AdminPage', () => {
  it('renders header with admin name and tab list', async () => {
    mockFetchSequence([{ json: { list: [], total: 0, page: 1, pageSize: 20 } }]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();
    expect(root.querySelector('.header h1')!.textContent).toContain('管理后台');
    expect(root.querySelector('.user-info')!.textContent).toContain('系统管理员');
    const tabs = root.querySelectorAll('.tab-item');
    expect(tabs.length).toBe(6);
  });

  it('logs out and clears storage', async () => {
    mockFetchSequence([{ json: { list: [], total: 0, page: 1, pageSize: 20 } }]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();
    (root.querySelector('#logoutBtn') as HTMLElement).click();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(window.location.hash).toBe('#/login');
  });

  it('loads project data on mount and renders rows', async () => {
    const list = [
      { id: 1, name: '项目A', code: 'P001', created_at: '2024-01-01T00:00:00' },
      { id: 2, name: '项目B', code: 'P002', created_at: '2024-01-02T00:00:00' },
    ];
    mockFetchSequence([{ json: { list, total: 2, page: 1, pageSize: 20 } }]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();

    const rows = root.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('项目A');
    expect(rows[1].textContent).toContain('P002');
  });

  it('shows empty state when API returns no rows', async () => {
    mockFetchSequence([{ json: { list: [], total: 0, page: 1, pageSize: 20 } }]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();
    expect(root.querySelector('.empty')!.textContent).toBe('暂无数据');
  });

  it('shows error toast when load fails', async () => {
    mockFetchSequence([{ ok: false, status: 500, json: { error: '加载错误' } }]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();
    const toast = document.querySelector('.toast.toast-error');
    expect(toast).not.toBeNull();
    expect(toast!.textContent).toBe('加载错误');
  });

  it('switching tab triggers reload with proper endpoint', async () => {
    const fetchMock = mockFetchSequence([
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
    ]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();

    const groupsTab = root.querySelector('[data-tab="groups"]') as HTMLElement;
    groupsTab.click();
    await flush();
    const allUrls = fetchMock.mock.calls.map(c => c[0]);
    expect(allUrls.some(u => (u as string).includes('/api/admin/groups'))).toBe(true);
    expect(groupsTab.classList.contains('active')).toBe(true);
  });

  it('search button triggers a request including the keyword', async () => {
    const fetchMock = mockFetchSequence([
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
    ]);
    const root = setupContainer();
    new AdminPage(root);
    await flush();

    (root.querySelector('#searchInput') as HTMLInputElement).value = 'foo';
    (root.querySelector('#searchBtn') as HTMLElement).click();
    await flush();
    const lastUrl = fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0] as string;
    expect(lastUrl).toContain('keyword=foo');
  });

  it('delete button triggers DELETE call after confirm', async () => {
    const list = [{ id: 99, name: '待删除', code: 'PX', created_at: '2024-01-01T00:00:00' }];
    const fetchMock = mockFetchSequence([
      { json: { list, total: 1, page: 1, pageSize: 20 } },
      { json: { success: true } },
      { json: { list: [], total: 0, page: 1, pageSize: 20 } },
    ]);
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true));

    const root = setupContainer();
    new AdminPage(root);
    await flush();

    const deleteBtn = root.querySelector('[data-delete="99"]') as HTMLElement;
    expect(deleteBtn).not.toBeNull();
    deleteBtn.click();
    await flush();

    const calls = fetchMock.mock.calls.map(c => ({ url: c[0], method: (c[1] || {}).method }));
    expect(calls.some(c => (c.url as string).includes('/api/admin/projects/99') && c.method === 'DELETE')).toBe(true);
  });
});
