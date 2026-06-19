import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VirtualList } from '../src/components/VirtualList';
import type { HazardRecord } from '../src/types';

function setupContainer(): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  return root;
}

function makeItem(id: number, overrides: Partial<HazardRecord> = {}): HazardRecord {
  return {
    id,
    project_id: 1,
    floor_id: 1,
    area_id: 1,
    hazard_type_id: 6,
    group_id: 1,
    description: `desc ${id}`,
    photos: '',
    status: 'pending',
    executor_id: 2,
    supervisor_id: null,
    rectification_desc: null,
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
    remaining_days: 30,
    ...overrides,
  };
}

describe('VirtualList', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders skeleton structure on construction', () => {
    const root = setupContainer();
    const loadData = vi.fn().mockResolvedValue({ list: [], total: 0 });
    new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    expect(root.querySelector('.virtual-list-container')).not.toBeNull();
    expect(root.querySelector('.virtual-list-phantom')).not.toBeNull();
    expect(root.querySelector('.virtual-list-content')).not.toBeNull();
  });

  it('loads first page on init and shows empty state when no data', async () => {
    const root = setupContainer();
    const loadData = vi.fn().mockResolvedValue({ list: [], total: 0 });
    new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    await Promise.resolve();
    await Promise.resolve();
    expect(loadData).toHaveBeenCalledWith(1, 50);
    expect(root.querySelector('.empty')!.textContent).toBe('暂无数据');
  });

  it('renders items with default item template', async () => {
    const root = setupContainer();
    const list = [makeItem(1), makeItem(2)];
    const loadData = vi.fn().mockResolvedValue({ list, total: 2 });
    new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    await Promise.resolve();
    await Promise.resolve();
    const items = root.querySelectorAll('.virtual-list-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('#1');
    expect(items[0].textContent).toContain('HTP');
  });

  it('uses custom renderItem when supplied', async () => {
    const root = setupContainer();
    const list = [makeItem(1)];
    const loadData = vi.fn().mockResolvedValue({ list, total: 1 });
    const renderItem = vi.fn((item: HazardRecord) => {
      const el = document.createElement('div');
      el.className = 'custom-item';
      el.textContent = `custom-${item.id}`;
      return el;
    });
    new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData, renderItem });
    await Promise.resolve();
    await Promise.resolve();
    expect(renderItem).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.custom-item')!.textContent).toBe('custom-1');
  });

  it('triggers onItemClick when an item is clicked', async () => {
    const root = setupContainer();
    const list = [makeItem(7)];
    const loadData = vi.fn().mockResolvedValue({ list, total: 1 });
    const onItemClick = vi.fn();
    new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData, onItemClick });
    await Promise.resolve();
    await Promise.resolve();
    (root.querySelector('.virtual-list-item') as HTMLElement).click();
    expect(onItemClick).toHaveBeenCalledTimes(1);
    expect(onItemClick.mock.calls[0][0].id).toBe(7);
  });

  it('phantom height is set to total * itemHeight', async () => {
    const root = setupContainer();
    const list = [makeItem(1)];
    const loadData = vi.fn().mockResolvedValue({ list, total: 100 });
    new VirtualList(root, { itemHeight: 50, containerHeight: 200, loadData });
    await Promise.resolve();
    await Promise.resolve();
    expect((root.querySelector('.virtual-list-phantom') as HTMLElement).style.height).toBe('5000px');
  });

  it('refresh() reloads data', async () => {
    const root = setupContainer();
    let count = 0;
    const loadData = vi.fn(async () => {
      count += 1;
      return { list: [makeItem(count)], total: 1 };
    });
    const vl = new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    await Promise.resolve();
    await Promise.resolve();
    expect(loadData).toHaveBeenCalledTimes(1);
    await vl.refresh();
    expect(loadData).toHaveBeenCalledTimes(2);
  });

  it('reset() clears the data and shows empty state', async () => {
    const root = setupContainer();
    const list = [makeItem(1), makeItem(2)];
    const loadData = vi.fn().mockResolvedValue({ list, total: 2 });
    const vl = new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    await Promise.resolve();
    await Promise.resolve();
    vl.reset();
    expect(root.querySelector('.empty')!.textContent).toBe('暂无数据');
    expect((root.querySelector('.virtual-list-phantom') as HTMLElement).style.height).toBe('0px');
  });

  it('rolls back loadedPages on loadData error so it can retry', async () => {
    const root = setupContainer();
    let calls = 0;
    const loadData = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('network');
      return { list: [makeItem(1)], total: 1 };
    });
    const vl = new VirtualList(root, { itemHeight: 60, containerHeight: 300, loadData });
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toBe(1);
    await vl.refresh();
    expect(calls).toBeGreaterThanOrEqual(2);
  });
});
