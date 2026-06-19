import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutorPage } from '../src/pages/ExecutorPage';

function setupContainer(): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

async function flush() {
  for (let i = 0; i < 15; i++) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
  await new Promise(resolve => setTimeout(resolve, 0));
}

function fakeFetch(handler: (url: string, init: any) => any) {
  const fn = vi.fn().mockImplementation(async (url: string, init: any) => {
    const resp = handler(url, init || {});
    if (resp instanceof Response) return resp;
    return {
      ok: resp.ok ?? true,
      status: resp.status ?? 200,
      json: vi.fn().mockResolvedValue(resp.json ?? {}),
      blob: vi.fn().mockResolvedValue(new Blob(['x'])),
    };
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ id: 2, username: 'executor', role: 'executor', name: '执行人甲' }));
  localStorage.setItem('token', 'tok');
  delete (window as any).location;
  (window as any).location = { hash: '' };
});

function defaultHandler(extra: any[] = []) {
  return (url: string) => {
    if (url.includes('/api/common/groups/all')) return { json: [{ id: 1, name: '土建组' }] };
    if (url.includes('/api/common/deadline-rules/all')) return { json: [] };
    if (url.includes('/api/common/projects/all')) return { json: [{ id: 1, name: '项目A' }] };
    if (url.includes('/api/common/floors/all')) return { json: [{ id: 1, name: 'F1' }] };
    if (url.includes('/api/common/areas/all')) return { json: [{ id: 1, name: 'A1' }] };
    if (url.includes('/api/common/hazard-types/all')) return { json: [{ id: 1, name: 'HT', parent_id: null }] };
    if (url.includes('/api/executor/hazards/export')) return { json: {} };
    if (url.includes('/api/executor/hazards')) {
      return { json: { list: extra, total: extra.length, page: 1, pageSize: 50 } };
    }
    return { json: {} };
  };
}

describe('ExecutorPage', () => {
  it('renders header with executor name and filter form', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();
    expect(root.querySelector('.header h1')!.textContent).toContain('执行人');
    expect(root.querySelector('.user-info')!.textContent).toContain('执行人甲');
    expect(root.querySelector('#searchBtn')).not.toBeNull();
    expect(root.querySelector('#resetBtn')).not.toBeNull();
    expect(root.querySelector('#addBtn')).not.toBeNull();
    expect(root.querySelector('#exportBtn')).not.toBeNull();
  });

  it('logs out clears storage and redirects', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();
    (root.querySelector('#logoutBtn') as HTMLElement).click();
    expect(localStorage.getItem('token')).toBeNull();
    expect(window.location.hash).toBe('#/login');
  });

  it('populates groups dropdown from commonApi.getAllGroups', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();
    const groupSelect = root.querySelector('#groupId') as HTMLSelectElement;
    expect(groupSelect.options.length).toBe(2);
    expect(groupSelect.options[1].textContent).toBe('土建组');
  });

  it('search button reloads list with filters applied', async () => {
    const fn = fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();

    (root.querySelector('#status') as HTMLSelectElement).value = 'pending';
    (root.querySelector('#keyword') as HTMLInputElement).value = 'crack';
    (root.querySelector('#searchBtn') as HTMLElement).click();
    await flush();
    const urls = fn.mock.calls.map(c => c[0] as string);
    expect(urls.some(u => u.includes('status=pending') && u.includes('keyword=crack'))).toBe(true);
  });

  it('reset button clears keyword and status', async () => {
    const fn = fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();

    (root.querySelector('#status') as HTMLSelectElement).value = 'pending';
    (root.querySelector('#keyword') as HTMLInputElement).value = 'foo';
    (root.querySelector('#resetBtn') as HTMLElement).click();
    await flush();

    expect((root.querySelector('#status') as HTMLSelectElement).value).toBe('');
    expect((root.querySelector('#keyword') as HTMLInputElement).value).toBe('');
  });

  it('export button triggers a request to the export endpoint', async () => {
    // mock URL.createObjectURL/revokeObjectURL since downloadBlob uses them
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const fn = fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();

    (root.querySelector('#exportBtn') as HTMLElement).click();
    await flush();

    const urls = fn.mock.calls.map(c => c[0] as string);
    expect(urls.some(u => u.includes('/api/executor/hazards/export'))).toBe(true);
  });

  it('add button opens a hazard form modal', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new ExecutorPage(root);
    await flush();
    (root.querySelector('#addBtn') as HTMLElement).click();
    await flush();
    const modal = root.querySelector('#modalContainer .modal');
    expect(modal).not.toBeNull();
  });
});
