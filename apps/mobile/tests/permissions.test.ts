import type { MemberRole } from '@kirafin/core';
import { describe, expect, it } from 'vitest';
import { canManageWorkspace } from '../src/workspace/permissions';

describe('workspace permissions', () => {
  it('lets only the owner manage the workspace', () => {
    expect(canManageWorkspace('owner')).toBe(true);
    expect(canManageWorkspace('member')).toBe(false);
  });

  it('rejects a legacy admin role', () => {
    expect(canManageWorkspace('admin' as unknown as MemberRole)).toBe(false);
  });
});
