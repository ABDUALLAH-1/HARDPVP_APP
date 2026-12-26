import { describe, expect, it, vi } from 'vitest';
import { memberMeetsLevel } from '../bot/commands/helpers.js';
import { safeListener } from '../bot/safeListener.js';
import { isSafeRedirect } from '../api/routes/auth.js';
import {
  collectRoleIds,
  containsMongoOperators,
  findRoleSafetyViolation,
  stripReserved,
  validateSectionPatch,
} from '../api/validation.js';
import { isPrivateAddress } from '../services/botProfileService.js';
import { DEFAULT_DEV_SESSION_SECRET, resolveSessionSecret } from '../config/env.js';

const GUILD_ID = '111111111111111111';
const OWNER_ID = '999999999999999999';

const fakeMember = (opts: { id: string; admin?: boolean; modPerm?: boolean }) =>
  ({
    id: opts.id,
    guild: { id: GUILD_ID, ownerId: OWNER_ID },
    permissions: {
      has: (flag: bigint) =>
        Boolean(opts.admin) || (Boolean(opts.modPerm) && (flag === 1n << 40n || flag === 1n << 2n)),
    },
  }) as never;

describe('command permission levels', () => {
  it('moderator and admin commands are not available to regular members', () => {
    const regular = fakeMember({ id: '222222222222222222' });
    expect(memberMeetsLevel(regular, 'everyone')).toBe(true);
    expect(memberMeetsLevel(regular, 'moderator')).toBe(false);
    expect(memberMeetsLevel(regular, 'admin')).toBe(false);
  });

  it('whoever may time out or ban members on Discord counts as moderator, not admin', () => {
    const mod = fakeMember({ id: '222222222222222223', modPerm: true });
    expect(memberMeetsLevel(mod, 'moderator')).toBe(true);
    expect(memberMeetsLevel(mod, 'admin')).toBe(false);
  });

  it('admins pass every level', () => {
    const admin = fakeMember({ id: '222222222222222222', admin: true });
    expect(memberMeetsLevel(admin, 'admin')).toBe(true);
    expect(memberMeetsLevel(admin, 'moderator')).toBe(true);
  });
});

describe('request body validation', () => {
  it('stripReserved removes guildId/_id/timestamps and $-operators', () => {
    expect(stripReserved({ guildId: 'x', _id: 'y', createdAt: 1, $where: 'z', name: 'ok' })).toEqual({ name: 'ok' });
    expect(stripReserved('not an object')).toEqual({});
  });

  it('detects Mongo operators at any depth', () => {
    expect(containsMongoOperators({ a: { b: [{ $gt: 1 }] } })).toBe(true);
    expect(containsMongoOperators({ a: { b: [{ c: 1 }] } })).toBe(false);
  });

  it('collects granting role ids but skips ignore/notify lists', () => {
    const ids = collectRoleIds({
      regularAutoroles: ['100000000000000001'],
      binds: [{ roleIds: ['100000000000000002'] }],
      ignoredRoles: ['100000000000000003'],
      notifyRoles: ['100000000000000004'],
      channelId: '100000000000000005',
    });
    expect([...ids].sort()).toEqual(['100000000000000001', '100000000000000002']);
  });

  it('role safety blocks admin roles and roles above a non-admin editor', () => {
    const roles = new Map<string, unknown>([
      [
        '100000000000000001',
        { id: '100000000000000001', name: 'Admin', position: 3, permissions: { has: () => true } },
      ],
      [
        '100000000000000002',
        { id: '100000000000000002', name: 'Helper', position: 8, permissions: { has: () => false } },
      ],
      [
        '100000000000000003',
        { id: '100000000000000003', name: 'Member', position: 2, permissions: { has: () => false } },
      ],
    ]);
    const guild = { id: GUILD_ID, roles: { cache: roles } } as never;
    const editor = { isOwner: false, isAdminOrManageGuild: false, highestRolePosition: 5 };
    expect(findRoleSafetyViolation(guild, editor, ['100000000000000001'])?.code).toBe('ROLE_SAFETY_ADMIN_ESCALATION');
    expect(findRoleSafetyViolation(guild, editor, ['100000000000000002'])?.code).toBe('ACTOR_ROLE_TOO_LOW');
    expect(findRoleSafetyViolation(guild, editor, ['100000000000000003'])).toBeNull();
    expect(
      findRoleSafetyViolation(guild, { ...editor, isAdminOrManageGuild: true }, ['100000000000000001'])
    ).toBeNull();
  });

  it('section patches only accept known keys with the right JSON type', () => {
    const shape = { syncNames: false, ignoredRoles: [], honeypot: { enabled: false }, someTimeMs: null };
    expect(validateSectionPatch(shape, { syncNames: true })).toBeNull();
    expect(validateSectionPatch(shape, { someTimeMs: 5000 })).toBeNull();
    expect(validateSectionPatch(shape, { hacked: 1 })?.error).toBe('UNKNOWN_FIELD');
    expect(validateSectionPatch(shape, { syncNames: 'yes' })?.error).toBe('INVALID_FIELD_TYPE');
    expect(validateSectionPatch(shape, { ignoredRoles: 'x' })?.error).toBe('INVALID_FIELD_TYPE');
  });

  it('login redirects stay on this site', () => {
    expect(isSafeRedirect('/dashboard/1')).toBe(true);
    expect(isSafeRedirect('//evil.example')).toBe(false);
    expect(isSafeRedirect('/\\evil.example')).toBe(false);
    expect(isSafeRedirect('https://evil.example')).toBe(false);
  });
});

describe('runtime hardening', () => {
  it('safeListener logs a rejected handler instead of crashing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    safeListener('Test', async () => {
      throw new Error('boom');
    })();
    await new Promise((r) => setTimeout(r, 0));
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('bot profile image fetch refuses private network addresses', () => {
    expect(isPrivateAddress('127.0.0.1')).toBe(true);
    expect(isPrivateAddress('10.1.2.3')).toBe(true);
    expect(isPrivateAddress('192.168.0.10')).toBe(true);
    expect(isPrivateAddress('169.254.169.254')).toBe(true);
    expect(isPrivateAddress('::1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });

  it('production never runs on a missing or default session secret', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const prod = resolveSessionSecret(DEFAULT_DEV_SESSION_SECRET, 'production');
    expect(prod).not.toBe(DEFAULT_DEV_SESSION_SECRET);
    expect(prod.length).toBeGreaterThanOrEqual(64);
    expect(resolveSessionSecret('', 'production')).toBe(prod);
    const strong = 'x'.repeat(40);
    expect(resolveSessionSecret(strong, 'production')).toBe(strong);
    spy.mockRestore();
  });
});
