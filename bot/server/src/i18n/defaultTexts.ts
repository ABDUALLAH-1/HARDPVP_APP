import type { Language } from '@rockhard/shared';
import { SuggestionColumnModel } from '../db/models/Community.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { tr } from './index.js';

/** The texts the bot starts with (db/models/defaults.ts), in Arabic. Staff can rewrite all of them. */
export const DEFAULT_TEXTS = {
  'Appeal Your Ban — {server.name}': 'طلب فك الحظر — {server.name}',
  'Estimated turnaround: {appealTurnover} day(s).': 'مدة المراجعة المتوقعة بالأيام: {appealTurnover}.',
  'Submit Appeal': 'إرسال الطلب',
  'Welcome! One quick check': 'أهلًا بك! خطوة سريعة',
  'Press the button below to show that you are a real person and open **{server.name}**.':
    'اضغط على الزر أدناه لإثبات أنك شخص حقيقي والدخول إلى **{server.name}**.',
  'I am a real person': 'أنا شخص حقيقي',
  Help: 'مساعدة',
  'Thank you for opening a ticket, {user}. Tell us how we can help, and staff will answer soon.':
    'شكرًا على فتح التذكرة {user}. اكتب ما تحتاج إليه، وسيتم الرد من الإدارة قريبًا.',
  'Report a player': 'بلاغ عن لاعب',
  'Thank you for the report, {user}. Add your clips or screenshots here, and staff will look at them.':
    'شكرًا على البلاغ {user}. أضف المقاطع أو الصور هنا، وستراجعها الإدارة.',
  'Roblox name of the player': 'اسم اللاعب في Roblox',
  'What happened, and when?': 'ماذا حدث، ومتى؟',
  'Account problem': 'مشكلة في الحساب',
  'We will look at your account, {user}. Never send a password here: staff will not ask for one.':
    'سنراجع حسابك {user}. لا ترسل كلمة مرور هنا أبدًا، فالإدارة لن تطلبها.',
  'Your Roblox name': 'اسمك في Roblox',
  'What is the problem?': 'ما المشكلة؟',
  'Game Ban appeal': 'تظلم من حظر اللعبة',
  'Your appeal has arrived, {user}. Staff will read it and answer you here.':
    'وصل تظلمك {user}. ستقرؤه الإدارة وترد عليك هنا.',
  'Why were you banned?': 'لماذا تم حظرك؟',
  'Why should we let you back?': 'لماذا نسمح لك بالعودة؟',
  'Need help?': 'تحتاج إلى مساعدة؟',
  'Press the button that fits, and a private channel with the staff of **{server.name}** opens.':
    'اضغط على الزر المناسب لفتح قناة خاصة بينك وبين إدارة **{server.name}**.',
  'Insults or harassment': 'إساءة أو مضايقة',
  Spam: 'رسائل مزعجة',
  'Scam or harmful link': 'احتيال أو رابط ضار',
  'Unfit content': 'محتوى غير لائق',
  "{user.nick}'s room": 'غرفة {user.nick}',
  'Welcome to **{server.name}**, {user}!': 'أهلًا بك في **{server.name}** {user}!',
  'Welcome, {user.nick}': 'أهلًا بك {user.nick}',
  'Member number {server.members}': 'العضو رقم {server.members}',
  Accept: 'قبول',
  Accepted: 'مقبول',
  Decline: 'رفض',
  Declined: 'مرفوض',
  'Submit a Suggestion': 'إرسال اقتراح',
  Suggestion: 'الاقتراح',
  'New Suggestion': 'اقتراح جديد',
  'Status: {suggestion.status}': 'الحالة: {suggestion.status}',
  Upvote: 'تأييد',
  Downvote: 'معارضة',
} as const satisfies Record<string, string>;

/** The columns a new suggestion board starts with. */
export const DEFAULT_COLUMNS = ['Pending Review', 'Under Consideration', 'Planned', 'Implemented'] as const;

const TO_ARABIC = new Map<string, string>(Object.entries(DEFAULT_TEXTS));
const TO_ENGLISH = new Map<string, string>(Object.entries(DEFAULT_TEXTS).map(([en, ar]) => [ar, en]));

const TRANSLATED = ['banAppeal', 'joinVerification', 'report', 'suggestions', 'tickets', 'voice', 'welcome'] as const;
type TranslatedSection = (typeof TRANSLATED)[number];

function replaceTexts<T>(value: T, words: Map<string, string>): T {
  if (typeof value === 'string') return (words.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((item) => replaceTexts(item, words)) as T;
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceTexts(item, words)])) as T;
}

/** The defaults are written in English (db/models/defaults.ts) and stored in Arabic. */
export const inArabic = <T>(value: T): T => replaceTexts(value, TO_ARABIC);

/**
 * The sections that change when a server switches its Bot Language: texts still equal to the default
 * are translated, and anything staff wrote themselves stays exactly as it is.
 */
export function translateDefaultTexts(
  config: Pick<GuildConfigDoc, TranslatedSection>,
  to: Language
): Partial<Pick<GuildConfigDoc, TranslatedSection>> {
  const words = to === 'ar' ? TO_ARABIC : TO_ENGLISH;
  return Object.fromEntries(
    TRANSLATED.map((key) => [key, replaceTexts<unknown>(config[key], words)] as const).filter(
      ([key, section]) => JSON.stringify(section) !== JSON.stringify(config[key])
    )
  );
}

/** Renames board columns that still have their default name. */
export async function translateDefaultColumns(guildId: string, to: Language): Promise<void> {
  const other = { core: { language: to === 'ar' ? 'en' : 'ar' } } as const;
  const next = { core: { language: to } };
  await Promise.all(
    DEFAULT_COLUMNS.map((name) =>
      SuggestionColumnModel.updateMany({ guildId, name: tr(other, name) }, { $set: { name: tr(next, name) } })
    )
  );
}
