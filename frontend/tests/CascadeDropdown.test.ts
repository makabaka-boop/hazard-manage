import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CascadeDropdown, createHazardCascade, createHazardTypeCascade } from '../src/components/CascadeDropdown';

function setupContainer(): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

describe('CascadeDropdown', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders trigger and panel hidden by default', () => {
    const c = setupContainer();
    new CascadeDropdown(c, {
      placeholder: '选择',
      levels: [
        { key: 'a', label: 'A', loadOptions: async () => [], hasChildren: false },
      ],
    });
    expect(c.querySelector('.cascade-trigger')!.textContent).toBe('选择');
    expect((c.querySelector('.cascade-panel') as HTMLElement).style.display).toBe('none');
  });

  it('opens on click and loads first level options', async () => {
    const c = setupContainer();
    const loadOptions = vi.fn().mockResolvedValue([
      { id: 1, name: 'Item One', code: 'O1' },
      { id: 2, name: 'Item Two', code: 'O2' },
    ]);
    new CascadeDropdown(c, {
      placeholder: 'pick',
      levels: [{ key: 'a', label: 'A', loadOptions, hasChildren: false }],
    });

    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();

    expect(loadOptions).toHaveBeenCalled();
    const opts = c.querySelectorAll('.cascade-option');
    expect(opts.length).toBe(2);
    expect(opts[0].textContent).toContain('Item One');
  });

  it('calls onChange when option clicked, and clears child levels', async () => {
    const c = setupContainer();
    const onChange = vi.fn();
    const loadL1 = vi.fn().mockResolvedValue([{ id: 11, name: 'P1', code: 'P1' }]);
    const loadL2 = vi.fn().mockResolvedValue([{ id: 21, name: 'F1', code: 'F1' }]);

    const cd = new CascadeDropdown(c, {
      placeholder: 'pick',
      levels: [
        { key: 'projectId', label: 'P', loadOptions: loadL1, hasChildren: true },
        { key: 'floorId', label: 'F', loadOptions: loadL2, hasChildren: false },
      ],
      onChange,
    });

    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();

    const firstOption = c.querySelectorAll('.cascade-option')[0] as HTMLElement;
    firstOption.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(loadL2).toHaveBeenCalledWith(11);
    const values = cd.getValue();
    expect(values.projectId).toBe(11);
    expect(values.floorId).toBeUndefined();
    expect(onChange).toHaveBeenCalled();
    const triggerText = c.querySelector('.cascade-trigger')!.textContent || '';
    expect(triggerText).toContain('P1');
  });

  it('shows empty state when no data', async () => {
    const c = setupContainer();
    new CascadeDropdown(c, {
      placeholder: 'p',
      levels: [{ key: 'k', label: 'L', loadOptions: async () => [], hasChildren: false }],
    });
    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(c.querySelector('.empty')!.textContent).toBe('暂无数据');
  });

  it('handles loadOptions errors by setting empty data', async () => {
    const c = setupContainer();
    new CascadeDropdown(c, {
      placeholder: 'p',
      levels: [{ key: 'k', label: 'L', loadOptions: async () => { throw new Error('boom'); }, hasChildren: false }],
    });
    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(c.querySelector('.empty')).not.toBeNull();
  });

  it('clear() resets values and closes panel', async () => {
    const c = setupContainer();
    const cd = new CascadeDropdown(c, {
      placeholder: 'pick',
      levels: [{ key: 'a', label: 'A', loadOptions: async () => [{ id: 1, name: 'X', code: 'X' }], hasChildren: false }],
    });
    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();
    (c.querySelector('.cascade-option') as HTMLElement).click();
    await Promise.resolve();

    cd.clear();
    expect(cd.getValue()).toEqual({});
    expect(cd.getLabels()).toEqual({});
    expect((c.querySelector('.cascade-panel') as HTMLElement).style.display).toBe('none');
  });

  it('closes when clicking outside', async () => {
    const c = setupContainer();
    new CascadeDropdown(c, {
      placeholder: 'p',
      levels: [{ key: 'k', label: 'L', loadOptions: async () => [], hasChildren: false }],
    });
    (c.querySelector('.cascade-trigger') as HTMLElement).click();
    await Promise.resolve();
    await Promise.resolve();
    document.body.click();
    expect((c.querySelector('.cascade-panel') as HTMLElement).style.display).toBe('none');
  });
});

describe('createHazardCascade / createHazardTypeCascade factories', () => {
  it('createHazardCascade builds 3-level structure', () => {
    const c = setupContainer();
    const cd = createHazardCascade(c);
    expect(cd).toBeInstanceOf(CascadeDropdown);
    expect(c.querySelector('.cascade-trigger')!.textContent).toBe('选择筛选条件');
  });

  it('createHazardTypeCascade builds 2-level structure', () => {
    const c = setupContainer();
    const cd = createHazardTypeCascade(c);
    expect(cd).toBeInstanceOf(CascadeDropdown);
    expect(c.querySelector('.cascade-trigger')!.textContent).toBe('选择隐患类型');
  });
});
