import { normalizeArabic } from '../utils/arabic.js';

/**
 * Ready-made Arabic names for typed commands, such as `h!مساعدة`. They always work, whatever the Bot Language.
 * The first name of each command is the one shown on the dashboard. Slash commands stay in English,
 * because Discord has no Arabic for them.
 */
export const ARABIC_COMMAND_NAMES: Record<string, readonly string[]> = {
  help: ['مساعدة', 'الأوامر', 'اوامر'],
  ping: ['بينج', 'بنج', 'بنق'],
  info: ['معلومات'],
  plugins: ['الإضافات', 'اضافات'],
  docs: ['الشرح', 'شرح'],
  dashboard: ['لوحة-التحكم', 'لوحة', 'داشبورد'],
  poll: ['تصويت', 'استطلاع'],
  session: ['جلسة'],
  broadcast: ['إذاعة', 'برودكاست'],
  profile: ['بروفايل', 'رانك'],
};

const simplify = (name: string) => normalizeArabic(name.toLowerCase()).replace(/[-_]/g, '');
const COMMAND_BY_NAME = new Map(
  Object.entries(ARABIC_COMMAND_NAMES).flatMap(([command, names]) =>
    names.map((name) => [simplify(name), command] as const)
  )
);

/** The command an Arabic name stands for. Different spellings, "-" and "_" do not matter. */
export const findArabicCommand = (name: string): string | null => COMMAND_BY_NAME.get(simplify(name)) ?? null;
