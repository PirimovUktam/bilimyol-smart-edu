import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeviceSession } from '@/core/services/deviceSessions';

const serviceMock = vi.hoisted(() => ({
  listMyDeviceSessions: vi.fn<() => Promise<DeviceSession[]>>(),
  revokeDeviceSession: vi.fn<(id: string) => Promise<boolean>>(),
}));

vi.mock('@/core/services/deviceSessions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/services/deviceSessions')>();
  return {
    ...actual,
    listMyDeviceSessions: serviceMock.listMyDeviceSessions,
    revokeDeviceSession: serviceMock.revokeDeviceSession,
  };
});

vi.mock('@/core/locales/useTranslation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/locales/useTranslation')>();
  return {
    ...actual,
    useTranslation: () => ({ language: 'uz' as const, t: actual.translate }),
  };
});

const hookState: {
  slots: unknown[];
  index: number;
  effects: Array<{ deps?: unknown[]; prevDeps?: unknown[]; fn: () => void | (() => void) }>;
} = { slots: [], index: 0, effects: [] };

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)): [T, React.Dispatch<React.SetStateAction<T>>] => {
      const slot = hookState.index++;
      if (!(slot in hookState.slots)) {
        hookState.slots[slot] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState: React.Dispatch<React.SetStateAction<T>> = (next) => {
        hookState.slots[slot] = typeof next === 'function'
          ? (next as (prev: T) => T)(hookState.slots[slot] as T)
          : next;
      };
      return [hookState.slots[slot] as T, setState];
    },
    useCallback: <T extends (...args: never[]) => unknown>(fn: T, deps?: unknown[]): T => {
      const slot = hookState.index++;
      const prev = hookState.slots[slot] as { fn: T; deps?: unknown[] } | undefined;
      const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length
        || deps.some((d, i) => !Object.is(d, prev.deps![i]));
      if (changed) hookState.slots[slot] = { fn, deps };
      return (hookState.slots[slot] as { fn: T }).fn;
    },
    useRef: <T,>(initial: T) => {
      const slot = hookState.index++;
      if (!(slot in hookState.slots)) hookState.slots[slot] = { current: initial };
      return hookState.slots[slot] as React.MutableRefObject<T>;
    },
    useId: () => 'modal-test-id',
    useEffect: (fn: () => void | (() => void), deps?: unknown[]) => {
      const slot = hookState.index++;
      const prev = hookState.slots[slot] as { deps?: unknown[] } | undefined;
      const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length
        || deps.some((d, i) => !Object.is(d, prev.deps![i]));
      hookState.slots[slot] = { deps };
      if (changed) hookState.effects.push({ fn, deps });
    },
  };
});

import { DeviceSessionsDialog } from '@/features/profile/DeviceSessions';

function expand(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!React.isValidElement(node)) return node;
  if (typeof node.type === 'function') {
    return expand((node.type as (p: unknown) => React.ReactNode)(node.props));
  }
  const props = node.props as { children?: React.ReactNode };
  return props.children === undefined ? node : React.cloneElement(node, {}, expand(props.children));
}

function textContent(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (React.isValidElement(node)) return textContent((node.props as { children?: React.ReactNode }).children);
  return '';
}

function findAll(tree: React.ReactNode, predicate: (el: React.ReactElement) => boolean, out: React.ReactElement[] = []): React.ReactElement[] {
  if (Array.isArray(tree)) {
    for (const child of tree) findAll(child, predicate, out);
  } else if (React.isValidElement(tree)) {
    if (predicate(tree)) out.push(tree);
    const children = (tree.props as { children?: React.ReactNode }).children;
    if (children !== undefined) findAll(children, predicate, out);
  }
  return out;
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function renderDialog(isOpen = true, onClose = vi.fn()) {
  hookState.index = 0;
  hookState.effects = [];
  const tree = expand(DeviceSessionsDialog({ isOpen, onClose }));
  for (const eff of hookState.effects) eff.fn();
  return tree;
}

const sampleSessions: DeviceSession[] = [
  {
    id: 'sess-current',
    created_at: '2026-12-19T05:00:00.000Z',
    last_active_at: new Date(Date.now() - 2 * 60_000).toISOString(),
    user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
    ip: '198.51.100.10',
    client: 'web',
    device_label: 'Chrome · Windows',
    is_current: true,
  },
  {
    id: 'sess-other',
    created_at: '2026-12-18T10:30:00.000Z',
    last_active_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
    user_agent: 'Dart/3.13 (dart:io)',
    ip: '203.0.113.42',
    client: 'android',
    device_label: 'Android ilova',
    is_current: false,
  },
];

describe('DeviceSessionsDialog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    hookState.slots = [];
    hookState.index = 0;
    hookState.effects = [];
  });

  it('renders rows with current badge and revokes only non-current sessions after confirmation', async () => {
    serviceMock.listMyDeviceSessions
      .mockResolvedValueOnce(sampleSessions)
      .mockResolvedValueOnce([sampleSessions[0]]);
    serviceMock.revokeDeviceSession.mockResolvedValueOnce(true);

    renderDialog(true);
    await flushMicrotasks();
    const tree = renderDialog(true);

    const items = findAll(tree, (el) => el.type === 'li');
    expect(items).toHaveLength(2);

    const currentText = textContent(items[0]);
    expect(currentText).toContain('Chrome · Windows');
    expect(currentText).toContain('Şu qurilma');
    expect(currentText).toContain('198.51.100.10');
    expect(currentText).toContain('Kirgan vaqti');
    expect(currentText).toContain('Oxirgi faollik');
    expect(findAll(items[0], (el) => el.type === 'button' && textContent(el).includes('Çiqariş'))).toHaveLength(0);

    const otherText = textContent(items[1]);
    expect(otherText).toContain('Android ilova');
    expect(otherText).not.toContain('Şu qurilma');

    const signOutButtons = findAll(items[1], (el) => el.type === 'button' && textContent(el).includes('Çiqariş'));
    expect(signOutButtons).toHaveLength(1);

    // Click "Çiqariş" to open inline confirmation
    (signOutButtons[0].props as { onClick: () => void }).onClick();
    const confirmingTree = renderDialog(true);
    expect(textContent(confirmingTree)).toContain('Uşbu qurilmani hisobdan çiqarasizmi?');
    expect(serviceMock.revokeDeviceSession).not.toHaveBeenCalled();

    // Confirm revoke
    const confirmButtons = findAll(
      confirmingTree,
      (el) => el.type === 'button' && textContent(el).includes('Ha, çiqariş'),
    );
    expect(confirmButtons).toHaveLength(1);
    (confirmButtons[0].props as { onClick: () => void }).onClick();
    await flushMicrotasks();

    expect(serviceMock.revokeDeviceSession).toHaveBeenCalledTimes(1);
    expect(serviceMock.revokeDeviceSession).toHaveBeenCalledWith('sess-other');
    expect(serviceMock.listMyDeviceSessions).toHaveBeenCalledTimes(2);

    const afterTree = renderDialog(true);
    expect(findAll(afterTree, (el) => el.type === 'li')).toHaveLength(1);
  });

  it('renders empty state when there are no active sessions', async () => {
    serviceMock.listMyDeviceSessions.mockResolvedValueOnce([]);

    renderDialog(true);
    await flushMicrotasks();
    const tree = renderDialog(true);

    expect(textContent(tree)).toContain('Faol sessiya topilmadi');
  });

  it('renders error state with retry action when loading fails', async () => {
    serviceMock.listMyDeviceSessions
      .mockRejectedValueOnce(new Error('rpc failed'))
      .mockResolvedValueOnce(sampleSessions);

    renderDialog(true);
    await flushMicrotasks();
    const errTree = renderDialog(true);

    expect(textContent(errTree)).toContain('Qurilmalar röyxatini yuklab bölmadi.');
    const retryButtons = findAll(
      errTree,
      (el) => el.type === 'button' && textContent(el).includes('Qayta uriniş'),
    );
    expect(retryButtons).toHaveLength(1);

    (retryButtons[0].props as { onClick: () => void }).onClick();
    await flushMicrotasks();
    const recoveredTree = renderDialog(true);
    expect(findAll(recoveredTree, (el) => el.type === 'li')).toHaveLength(2);
  });
});
