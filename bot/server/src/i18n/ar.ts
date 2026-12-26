/** Arabic for everything RockHard Bot writes in Discord, keyed by the English text. */
export const BOT_ARABIC = {
  '{description}\n\n**Usage:**\n{value}\n\n**Aliases:** {value2}\n**Docs:** {publicUrl}/docs#commands':
    '{description}\n\n**طريقة الاستخدام:**\n{value}\n\n**أسماء أخرى:** {value2}\n**الشرح:** {publicUrl}/docs#commands',
  '{summary}\n\nUse `{prefix}help <command>` for detailed usage or visit {publicUrl}/docs':
    '{summary}\n\nلشرح أي أمر: `{prefix}help <command>` أو زيارة {publicUrl}/docs',
  '**{defaultName} Docs:** {publicUrl}/docs#{slug}': '**شرح {defaultName}:** {publicUrl}/docs#{slug}',
  '**{defaultName} Settings:** {value}': '**إعدادات {defaultName}:** {value}',
  '**Content:** {excerpt}': '**المحتوى:** {excerpt}',
  '**Gateway:** Operational ({ping}ms)\n**Database:** Connected\n**Dashboard:** {publicUrl}':
    '**الاتصال:** يعمل ({ping}ms)\n**قاعدة البيانات:** متصلة\n**لوحة التحكم:** {publicUrl}',
  '**Prefix:** `{prefix}`\n**Dashboard:** {publicUrl}/dashboard/{guild}\n**Documentation:** {publicUrl}/docs':
    '**البادئة:** `{prefix}`\n**لوحة التحكم:** {publicUrl}/dashboard/{guild}\n**الشرح:** {publicUrl}/docs',
  '`{duration}` is not a duration. Try `10m`, `2h` or `7d`.':
    '`{duration}` ليست مدة صحيحة. أمثلة: `10m` أو `2h` أو `7d`.',
  Admin: 'الإدارة',
  'Browse all RockHard Bot guides & plugin docs: {publicUrl}/docs': 'كل شروحات RockHard Bot وإضافاته: {publicUrl}/docs',
  'Command: {prefix}{name}': 'الأمر: {prefix}{name}',
  'Commands: {category} ({count})': 'أوامر {category} ({count})',
  'Custom command': 'أمر مخصص',
  'Done.': 'تم.',
  'Duration must be between {time} and {time2}.': 'يجب أن تكون المدة بين {time} و{time2}.',
  Information: 'معلومات',
  'RockHard Bot Commands ({count})': 'أوامر RockHard Bot ({count})',
  'RockHard Bot Plugins ({count})': 'إضافات RockHard Bot ({count})',
  'RockHard Bot System Status': 'حالة نظام RockHard Bot',
  'RockHard Bot uptime: **{time}**': 'مدة تشغيل RockHard Bot: **{time}**',
  "RockHard Bot's highest role must sit above **{name}** in Server Settings -> Roles.":
    'يجب أن تكون أعلى رتبة لدى RockHard Bot فوق **{name}** في إعدادات السيرفر ← الرتب.',
  'No custom commands enabled in this server.': 'لا توجد أوامر مخصصة مفعلة في هذا السيرفر.',
  None: 'لا يوجد',
  'Open RockHard Bot Dashboard: {value}': 'فتح لوحة تحكم RockHard Bot: {value}',
  'Please wait {time} before using `{command}` again.': 'يرجى الانتظار {time} قبل استخدام `{command}` مرة أخرى.',
  'Pong! Gateway latency is **{val}**.': 'بونق! سرعة الاستجابة **{val}**.',
  'Role **{name}** cannot be self-assigned.': 'لا يمكن للأعضاء أخذ الرتبة **{name}** بأنفسهم.',
  'Role Safety: **{name}** has Administrator/Manage Server permissions and cannot be self-assigned.':
    'حماية الرتب: لدى **{name}** صلاحية المسؤول أو إدارة السيرفر، ولا يمكن للأعضاء أخذها بأنفسهم.',
  'Search RockHard Bot Docs for `{q}`: {publicUrl}/docs?q={value}':
    'البحث في شرح RockHard Bot عن `{q}`: {publicUrl}/docs?q={value}',
  'Server **{name}** is running on Shard **#{shardId}** of **{total}** ({value}ms).':
    'السيرفر **{name}** يعمل على الشارد **#{shardId}** من أصل **{total}** ({value}ms).',
  'This command is for server moderators only.': 'هذا الأمر لمشرفي السيرفر فقط.',
  'This command is not available.': 'هذا الأمر غير متاح.',
  'This command requires Administrator or Manage Server permission.':
    'هذا الأمر يحتاج إلى صلاحية المسؤول (Administrator) أو إدارة السيرفر.',
  Utility: 'أدوات',
  'You cannot use this command here.': 'لا يمكنك استخدام هذا الأمر هنا.',
  'You were removed from **{server}** because your account wrote in a trap channel that real members never use.\n\nYour account may be hacked. Change your password, and remove apps you do not know in your Discord settings. After that you can join the server again.':
    'تمت إزالتك من **{server}** لأن حسابك كتب في قناة فخ لا يستخدمها الأعضاء الحقيقيون أبدًا.\n\nقد يكون حسابك مخترقًا. يرجى تغيير كلمة المرور، وإزالة التطبيقات التي لا تعرفها من إعدادات ديسكورد. بعد ذلك يمكنك دخول السيرفر من جديد.',
  'Wrote in the Honeypot Channel': 'كتب في القناة الفخ',
  'Honeypot Channel caught an account': 'القناة الفخ كشفت حسابًا',
  '**User:** <@{user}> ({username})': '**المستخدم:** <@{user}> ({username})',
  'RockHard Bot deleted their messages from the last day and removed them. They can join again.':
    'حذف RockHard Bot رسائل هذا الحساب من آخر يوم وأزاله من السيرفر. يمكنه الدخول من جديد.',
  '**RockHard Bot could not remove them.** Check that its role is above theirs and that it may ban members.':
    '**لم يتمكن RockHard Bot من إزالة هذا الحساب.** يرجى التأكد من أن رتبته فوق رتبة الحساب ومن صلاحية حظر الأعضاء.',
  '⚠️ Do not write here': '⚠️ يرجى عدم الكتابة هنا',
  'This channel catches hacked accounts. Anyone who writes here is removed from the server automatically.':
    'هذه القناة تكشف الحسابات المخترقة. كل من يكتب هنا تتم إزالته من السيرفر تلقائيًا.',
  'The Honeypot Channel in {server} switched itself off': 'توقفت القناة الفخ في {server} تلقائيًا',
  'It removed {count} accounts within {minutes} minutes. Is <#{channel}> really a trap that no real member uses? If it is, turn it on again on the dashboard under Security.':
    'أزالت {count} من الحسابات خلال {minutes} من الدقائق. هل <#{channel}> قناة فخ فعلًا ولا يستخدمها أي عضو حقيقي؟ إذا كانت كذلك فيمكن تفعيلها من جديد في لوحة التحكم ضمن الحماية.',
  'That member is not in this server.': 'هذا العضو ليس في هذا السيرفر.',
  "RockHard Bot can't post in that channel. Check its permissions there.":
    'لا يستطيع RockHard Bot النشر في تلك القناة. يرجى التأكد من صلاحياته فيها.',
  'Usage: {usage}\nA poll needs 2 to 10 answers with up to 55 characters each, and runs for 1 hour to 32 days.':
    'طريقة الاستخدام: {usage}\nيحتاج التصويت إلى إجابتين على الأقل و10 كحد أقصى، بطول 55 حرفًا لكل إجابة، ومدته من ساعة إلى 32 يومًا.',
  'HARDPVP app': 'تطبيق HARDPVP',
  '<@{user}> reached **{level}**!': 'وصل <@{user}> إلى **{level}**!',
  'Players is off in this server.': 'إضافة اللاعبين معطلة في هذا السيرفر.',
  'The HARDPVP app cannot be reached right now. Try again in a minute.':
    'تعذر الوصول إلى تطبيق HARDPVP الآن. حاول مرة أخرى بعد دقيقة.',
  'You have not linked your accounts yet. Get the HARDPVP app from {url} and sign in.':
    'لم تربط حساباتك بعد. حمّل تطبيق HARDPVP من {url} وسجّل الدخول.',
  'This member has not linked their accounts in the HARDPVP app yet.':
    'لم يربط هذا العضو حساباته في تطبيق HARDPVP بعد.',
  'Placement Matches left: {count}': 'الـ Placement Matches المتبقية: {count}',
} as const satisfies Record<string, string>;
