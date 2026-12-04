import type { MemberRole } from '@kirafin/core';

export function canManageWorkspace(role: MemberRole): boolean {
  return role === 'owner';
}

export function canUseLedger(role: MemberRole): boolean {
  return role === 'owner' || role === 'member';
}
