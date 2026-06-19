import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SupervisorPage } from '../src/pages/SupervisorPage';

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
  localStorage.setItem('user', JSON.stringify({ id: 4, username: 'supervisor', role: 'supervisor', name: '监督员甲' }));
  localStorage.setItem('token', 'tok');
  delete (window as any).location;
  (window as any).location = { hash: '' };
});

function defaultHandler(list: any[] = []) {
  return (url: string) => {
    if (url.includes('/api/common/groups/all')) return { json: [{ id: 1, name: '土建组' }, { id: 2, name: '机电组' }] };
    if (url.includes('/api/common/projects/all')) return { json: [] };
    if (url.includes('/api/common/hazards/export')) return { json: {} };
    if (url.includes('/api/supervisor/hazards')) {
      return { json: { list, total: list.length, page: 1, pageSize: 50 } };
    }
    return { json: {} };
  };
}

describe('SupervisorPage', () => {
  it('renders the page header and filter form', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();
    expect(root.querySelector('.header h1')!.textContent).toContain('监督人');
    expect(root.querySelector('.user-info')!.textContent).toContain('监督员甲');
    expect(root.querySelector('#warningStatus')).not.toBeNull();
    expect(root.querySelector('#exportBtn')).not.toBeNull();
  });

  it('logs out and redirects', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();
    (root.querySelector('#logoutBtn') as HTMLElement).click();
    expect(localStorage.getItem('token')).toBeNull();
    expect(window.location.hash).toBe('#/login');
  });

  it('populates groups dropdown', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();
    const sel = root.querySelector('#groupId') as HTMLSelectElement;
    expect(sel.options.length).toBe(3);
    expect(sel.options[1].textContent).toBe('土建组');
  });

  it('search applies status, warningStatus, groupId and keyword to request', async () => {
    const fn = fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();

    (root.querySelector('#status') as HTMLSelectElement).value = 'rectifying';
    (root.querySelector('#warningStatus') as HTMLSelectElement).value = 'overdue';
    (root.querySelector('#groupId') as HTMLSelectElement).value = '1';
    (root.querySelector('#keyword') as HTMLInputElement).value = 'leak';
    (root.querySelector('#searchBtn') as HTMLElement).click();
    await flush();

    const urls = fn.mock.calls.map(c => c[0] as string);
    expect(
      urls.some(
        u =>
          u.includes('status=rectifying') &&
          u.includes('warningStatus=overdue') &&
          u.includes('groupId=1') &&
          u.includes('keyword=leak')
      )
    ).toBe(true);
  });

  it('reset clears form fields', async () => {
    fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();

    (root.querySelector('#status') as HTMLSelectElement).value = 'closed';
    (root.querySelector('#keyword') as HTMLInputElement).value = 'foo';
    (root.querySelector('#warningStatus') as HTMLSelectElement).value = 'normal';
    (root.querySelector('#resetBtn') as HTMLElement).click();
    await flush();

    expect((root.querySelector('#status') as HTMLSelectElement).value).toBe('');
    expect((root.querySelector('#keyword') as HTMLInputElement).value).toBe('');
    expect((root.querySelector('#warningStatus') as HTMLSelectElement).value).toBe('');
  });

  it('export button calls supervisor export endpoint', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const fn = fakeFetch(defaultHandler());
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();
    (root.querySelector('#exportBtn') as HTMLElement).click();
    await flush();
    const urls = fn.mock.calls.map(c => c[0] as string);
    expect(urls.some(u => u.includes('/api/common/hazards/export'))).toBe(true);
  });

  it('clicking a hazard row opens detail modal with review actions for rectifying status', async () => {
    const list = [
      {
        id: 100,
        project_id: 1,
        floor_id: 1,
        area_id: 1,
        hazard_type_id: 6,
        group_id: 1,
        description: 'rectifying hazard',
        photos: '',
        status: 'rectifying',
        executor_id: 2,
        supervisor_id: null,
        rectification_desc: '已整改',
        rectification_photos: null,
        review_comment: null,
        deadline_date: '2099-01-01',
        created_at: '2024-01-01T00:00:00',
        rectified_at: null,
        closed_at: null,
        project_name: 'P',
        floor_name: 'F',
        area_name: 'A',
        hazard_type_name: 'HT',
        hazard_type_parent_name: 'HTP',
        group_name: 'G',
        executor_name: 'E',
        warning_status: 'normal',
        is_overdue: false,
        overdue_days: 0,
      },
    ];
    fakeFetch(defaultHandler(list));
    const root = setupContainer();
    new SupervisorPage(root);
    await flush();

    const item = root.querySelector('.virtual-list-item') as HTMLElement;
    expect(item).not.toBeNull();
    item.click();
    await flush();
    const modal = root.querySelector('#modalContainer .modal');
    expect(modal).not.toBeNull();
    expect(modal!.textContent).toContain('rectifying hazard');
  });
});
