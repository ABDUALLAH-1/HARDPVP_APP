import { FormSchema, type FormDefinition, type MessagePayload } from '@rockhard/shared';
import { BRAND_COLOR } from '../db/models/defaults.js';
import type { ChannelKey } from './blueprint.js';

const message = (title: string, lines: string[]): MessagePayload => ({
  mode: 'embed',
  allowMentions: false,
  embed: { title, description: lines.join('\n'), color: BRAND_COLOR },
});

/** Messages Setup saves in the Message Builder and posts. Staff edit them there. */
export const setupMessages = (
  appUrl: string,
  channelOf: (key: ChannelKey) => string | undefined
): Array<{ channel: ChannelKey; name: string; payload: MessagePayload }> => {
  const support = channelOf('support');
  return [
    {
      channel: 'rules',
      name: 'القوانين',
      payload: message('قوانين سيرفر HARDPVP', [
        '**1.** احترم الجميع. لا إساءة ولا تهديد ولا كلام عنصري، في الكتابة والصوت.',
        '**2.** لا رسائل مزعجة، ولا إعلانات، ولا دعوات لسيرفرات أخرى.',
        '**3.** لا محتوى غير لائق، ولا روابط مشبوهة، ولا نشر معلومات شخصية لأي أحد.',
        '**4.** لا غش ولا استغلال للأخطاء في اللعبة، ولا اتفاق على نتيجة أي Match.',
        '**5.** لا تنتحل شخصية الإدارة أو أي لاعب آخر.',
        '**6.** قرار الإدارة نهائي. إذا كان لديك اعتراض، افتح تذكرة ولا تناقشه في الشات.',
        '',
        'تسري هنا أيضًا قوانين Discord وRoblox وER:LC.',
      ]),
    },
    {
      channel: 'link-account',
      name: 'ربط الحساب',
      payload: message('اربط حسابك في HARDPVP', [
        `**1.** حمّل تطبيق HARDPVP من ${appUrl}`,
        '**2.** سجّل الدخول بحساب Discord نفسه الذي تستخدمه هنا.',
        '**3.** اربط حساب Roblox من داخل التطبيق. تحتاج إلى ذلك مرة واحدة فقط.',
        '**4.** خلال دقيقة تحصل هنا على رتبك، ويصبح اسمك في السيرفر هو اسمك في Roblox.',
        '',
        `بعدها ادخل السيرفر الخاص واضغط **F1** لاختيار الـ Mode والبحث عن Match.${
          support ? ` إذا واجهتك مشكلة، افتح تذكرة في <#${support}>.` : ''
        }`,
      ]),
    },
  ];
};

export const STAFF_FORM_NAME = 'التقديم للإدارة';

export function staffForm(channelId: string | null, reviewerRoles: string[]): FormDefinition {
  const question = (id: string, title: string, long = true) => ({
    id,
    type: long ? ('paragraph' as const) : ('short_answer' as const),
    title,
    required: true,
    maxLength: long ? 1000 : 100,
  });
  return FormSchema.parse({
    name: STAFF_FORM_NAME,
    description: 'أجب بصدق وبالتفصيل. ستراجع الإدارة طلبك وتصلك النتيجة في رسالة خاصة.',
    isOpen: true,
    responseSettings: { onePerMember: false, cooldownDays: 30, minMemberAgeDays: 7 },
    submissionSettings: {
      channelId,
      alertRoles: reviewerRoles.slice(0, 1),
      reviewerRoles,
      confirmationMessage: 'وصل طلبك. شكرًا لك، وستصلك النتيجة بعد المراجعة.',
      closedMessage: 'التقديم مغلق حاليًا.',
    },
    questions: [
      question('roblox', 'ما اسمك في Roblox؟', false),
      question('hours', 'كم ساعة يمكنك التواجد يوميًا، وفي أي وقت؟', false),
      question('experience', 'هل لديك خبرة سابقة في إدارة سيرفرات Discord أو ER:LC؟'),
      question('why', 'لماذا تريد الانضمام إلى إدارة HARDPVP؟'),
      question('case', 'لاعب يتهم آخر بالغش من دون دليل، والشات مشتعل. ماذا تفعل؟'),
    ],
  });
}
