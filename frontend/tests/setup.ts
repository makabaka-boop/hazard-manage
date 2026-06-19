import { afterEach, vi } from 'vitest';

afterEach(() => {
  // reset mocks between tests
  vi.restoreAllMocks();
  // clean storage and DOM between tests
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-test');
});
