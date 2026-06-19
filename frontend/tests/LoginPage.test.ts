import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LoginPage } from '../src/pages/LoginPage';

function setupContainer(): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

function mockFetchOnce(json: any, ok = true, status = 200) {
  const fn = vi.fn().mockResolvedValue({
    ok,
    status,
    json: vi.fn().mockResolvedValue(json),
    blob: vi.fn(),
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('LoginPage', () => {
  beforeEach(() => {
    delete (window as any).location;
    (window as any).location = { hash: '' };
    localStorage.clear();
  });

  it('renders the form', () => {
    const root = setupContainer();
    new LoginPage(root);
    expect(root.querySelector('h2')!.textContent).toBe('施工隐患管理系统');
    expect(root.querySelector('#username')).not.toBeNull();
    expect(root.querySelector('#password')).not.toBeNull();
    expect(root.querySelector('#loginBtn')).not.toBeNull();
  });

  it('shows error toast when fields are empty', () => {
    const root = setupContainer();
    new LoginPage(root);
    (root.querySelector('#loginBtn') as HTMLElement).click();
    const toast = document.querySelector('.toast.toast-error');
    expect(toast).not.toBeNull();
    expect(toast!.textContent).toBe('请输入用户名和密码');
  });

  it('logs in successfully and redirects admin to /admin', async () => {
    const root = setupContainer();
    new LoginPage(root);
    mockFetchOnce({ token: 't', user: { id: 1, username: 'admin', role: 'admin', name: '系统管理员' } });

    (root.querySelector('#username') as HTMLInputElement).value = 'admin';
    (root.querySelector('#password') as HTMLInputElement).value = 'admin123';
    (root.querySelector('#loginBtn') as HTMLElement).click();

    // wait for microtasks
    await new Promise(r => setTimeout(r, 0));

    expect(localStorage.getItem('token')).toBe('t');
    expect(JSON.parse(localStorage.getItem('user')!).role).toBe('admin');
    expect(window.location.hash).toBe('#/admin');
  });

  it('redirects executor to /executor', async () => {
    const root = setupContainer();
    new LoginPage(root);
    mockFetchOnce({ token: 't', user: { id: 2, username: 'e', role: 'executor', name: '张三' } });

    (root.querySelector('#username') as HTMLInputElement).value = 'e';
    (root.querySelector('#password') as HTMLInputElement).value = 'p';
    (root.querySelector('#loginBtn') as HTMLElement).click();
    await new Promise(r => setTimeout(r, 0));
    expect(window.location.hash).toBe('#/executor');
  });

  it('redirects supervisor to /supervisor', async () => {
    const root = setupContainer();
    new LoginPage(root);
    mockFetchOnce({ token: 't', user: { id: 4, username: 's', role: 'supervisor', name: '王' } });

    (root.querySelector('#username') as HTMLInputElement).value = 's';
    (root.querySelector('#password') as HTMLInputElement).value = 'p';
    (root.querySelector('#loginBtn') as HTMLElement).click();
    await new Promise(r => setTimeout(r, 0));
    expect(window.location.hash).toBe('#/supervisor');
  });

  it('shows error toast when backend returns error', async () => {
    const root = setupContainer();
    new LoginPage(root);
    mockFetchOnce({ error: '用户名或密码错误' }, false, 401);

    (root.querySelector('#username') as HTMLInputElement).value = 'a';
    (root.querySelector('#password') as HTMLInputElement).value = 'bad';
    (root.querySelector('#loginBtn') as HTMLElement).click();
    await new Promise(r => setTimeout(r, 0));

    const toasts = document.querySelectorAll('.toast.toast-error');
    expect(toasts.length).toBeGreaterThan(0);
    expect(toasts[toasts.length - 1].textContent).toBe('用户名或密码错误');
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('triggers login on Enter key in password field', async () => {
    const root = setupContainer();
    new LoginPage(root);
    mockFetchOnce({ token: 't', user: { id: 1, username: 'admin', role: 'admin', name: 'a' } });

    (root.querySelector('#username') as HTMLInputElement).value = 'admin';
    const pwd = root.querySelector('#password') as HTMLInputElement;
    pwd.value = 'admin123';
    pwd.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter' }));
    await new Promise(r => setTimeout(r, 0));
    expect(localStorage.getItem('token')).toBe('t');
  });
});
