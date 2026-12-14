import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => ({
  getSession: vi.fn() as ReturnType<typeof vi.fn> | undefined,
  getUser: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  supabase: {
    auth: {
      get getSession() {
        return authMock.getSession;
      },
      getUser: authMock.getUser,
    },
  },
}));

import { requireAuthenticatedUser } from '@/core/utils/authenticatedUser';

describe('requireAuthenticatedUser', () => {
  beforeEach(() => {
    authMock.getSession = vi.fn();
    authMock.getUser.mockReset();
  });

  it('uses local getSession() without paying a /auth/v1/user network round-trip when a session is active', async () => {
    const user = { id: 'u-1', email: 'learner@bilimyol.uz' };
    authMock.getSession!.mockResolvedValueOnce({ data: { session: { user } }, error: null });

    const resolved = await requireAuthenticatedUser();
    expect(resolved).toBe(user);
    expect(authMock.getSession).toHaveBeenCalledTimes(1);
    expect(authMock.getUser).not.toHaveBeenCalled();
  });

  it('falls back to getUser() when getSession is unavailable', async () => {
    authMock.getSession = undefined;
    const user = { id: 'u-2', email: 'fallback@bilimyol.uz' };
    authMock.getUser.mockResolvedValueOnce({ data: { user }, error: null });

    const resolved = await requireAuthenticatedUser();
    expect(resolved).toBe(user);
    expect(authMock.getUser).toHaveBeenCalledTimes(1);
  });

  it('throws when neither getSession nor getUser returns a user', async () => {
    authMock.getSession!.mockResolvedValueOnce({ data: { session: null }, error: null });
    authMock.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    await expect(requireAuthenticatedUser()).rejects.toThrow('Autentifikatsiyadan');
  });
});
