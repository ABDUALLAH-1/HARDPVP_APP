import { z } from 'zod';

/**
 * What Players may and may not do in a fight, in the owners' own words. Lines that start with `# ` are headings
 * and lines that start with `- ` are points.
 */
export interface FightRules {
  en: string;
  ar: string;
  /** Goes up when a change is important, and then everybody accepts them again. */
  version: number;
}

const text = z.string().trim().min(2).max(6_000);
export const fightRulesInputSchema = z.object({ en: text, ar: text, important: z.boolean() });

/** What everybody reads until the owners write their own. */
export const FIRST_FIGHT_RULES: FightRules = {
  version: 1,
  en: `# Weapons
- Only the weapons the server allows. The others are turned off in the game itself.

# Fair play
- No cheats, no exploits and no program that aims, moves or sees for you.
- No glitches that put you inside walls or outside the map.
- Do not lose on purpose and do not trade wins.
- Do not use a second account to play while you are banned or to fight weaker players.

# Respect
- No insults, threats or hate, in voice or in chat.

# When somebody breaks a rule
- Finish the match, open it on your profile and report the player. A link to a video helps most.
- Staff look at every report. Breaking a rule can cost you a warning or a ban.`,
  ar: `# الأسلحة
- الأسلحة المسموحة في السيرفر فقط، والباقي مقفل من اللعبة نفسها.

# اللعب النظيف
- ممنوع الهاكات والثغرات وأي برنامج يصوّب أو يتحرك أو يرى بدلاً منك.
- ممنوع القلتشات التي تدخلك في الجدران أو تخرجك من الماب.
- لا تخسر عمداً ولا تتبادل الفوز مع أحد.
- لا تستخدم حساباً ثانياً لتلعب وأنت محظور أو لتواجه لاعبين أضعف منك.

# الاحترام
- ممنوع السب والتهديد والكراهية، في الصوت أو في الشات.

# إذا خالف أحد القوانين
- أكمل المباراة، ثم افتحها من ملفك وبلّغ عن اللاعب. رابط الفيديو يساعد أكثر من أي شيء.
- الإدارة تراجع كل بلاغ. مخالفة القوانين قد تكلفك إنذاراً أو حظراً.`,
};
