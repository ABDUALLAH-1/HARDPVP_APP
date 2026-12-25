# تشغيل HARDPVP لأول مرة

الخطوات دي بتتعمل مرة واحدة. كل المفاتيح بتتكتب في ملف واحد اسمه `.env` على سيرفر Awtad، ومش بتتحط في GitHub ولا في أي شات.

## 1. MongoDB

1. من [cloud.mongodb.com](https://cloud.mongodb.com) اعمل Project جديد اسمه HARDPVP، وبعدين **Create cluster** واختار **Free**.
2. من **Database Access** اعمل مستخدم بباسورد، وصلاحيته **Read and write to any database**.
3. من **Clusters** دوس **Connect** ثم **Drivers** وانسخ العنوان اللي بيبدأ بـ `mongodb+srv://`، وحط الباسورد مكان `<db_password>`.
4. من **Network Access** لازم تضيف عنوان سيرفر Awtad. لو مش عارفه، كمّل باقي الخطوات وشغّل السيرفر: الـ console هيكتبلك العنوان اللي تضيفه بالظبط.

## 2. Discord

1. من [discord.com/developers/applications](https://discord.com/developers/applications) اعمل **New Application** باسم HARDPVP.
2. من **OAuth2** ضيف الـ redirect ده:

   ```
   https://hardpvp.awtadlabs.com/auth/discord/callback
   ```
3. من نفس الصفحة خد الـ **Client ID** والـ **Client Secret**.

## 3. Roblox

محتاج حساب ID verified.

1. من [صفحة OAuth 2.0 Apps](https://create.roblox.com/dashboard/credentials?activeTab=OAuthTab) اعمل **Create App**.
2. الـ category: **Account Linking Tools**. والـ permissions: `openid` و`profile` بس.
3. الـ redirect URL:

   ```
   https://hardpvp.awtadlabs.com/auth/roblox/callback
   ```
4. الـ Entry Link هو `https://hardpvp.awtadlabs.com`، والخصوصية `https://hardpvp.awtadlabs.com/privacy`، والشروط `https://hardpvp.awtadlabs.com/terms`.
5. قبل المراجعة الحد 10 لاعبين. مش محتاج تستنى: من غير Roblox OAuth اللاعب يدخل السيرفر، ويكتب اسمه في التطبيق، ويوصله جوه اللعبة كود يبدأ بـ `TRY HARD #` يكتبه في التطبيق. ولو الكود ماوصلش، الستاف يقدر يربطه من **Staff** ثم **Players** ثم **Link**.

## 4. ER:LC

من إعدادات السيرفر جوه اللعبة، تحت **ER:LC API**، خد الـ server key.

## 5. LiveKit

من [cloud.livekit.io](https://cloud.livekit.io) اعمل project، ومن **Settings** ثم **Keys** خد العنوان والـ key والـ secret. من غيرهم كل حاجة بتشتغل ما عدا الـ voice.

## 6. ملف `.env` على Awtad

في صفحة الملفات بتاعة سيرفر HARDPVP هتلاقي ملف `.env` جاهز. افتحه واملا السطور الفاضية:

```
PORT=20049
PUBLIC_URL=https://hardpvp.awtadlabs.com
MONGODB_URI=
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
DISCORD_BOT_TOKEN=
ROBLOX_CLIENT_ID=
ROBLOX_CLIENT_SECRET=
ERLC_SERVER_KEY=
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
OWNER_DISCORD_IDS=
```

`DISCORD_BOT_TOKEN` بيحدّث صور وأسامي اللاعبين من Discord مرة في اليوم. من نفس صفحة التطبيق في Discord Developer Portal: **Bot** ثم **Reset Token**. البوت مش محتاج صلاحيات ومش لازم يدخل أي سيرفر. من غيره كل حاجة بتشتغل، بس الصورة بتتحدّث لما اللاعب يسجّل دخول تاني بس.

`OWNER_DISCORD_IDS` هو الـ Discord user ID بتاعك، عشان تدخل لوحة الستاف من أول مرة. بعد كده الصلاحيات بتيجي من السيرفر نفسه: صاحب السيرفر والـ co-owners والـ admins والـ mods.

بعدها restart للسيرفر. نفس الـ restart هو اللي بينزّل أي تحديث جديد للـ backend.

## 7. أول تشغيل جوه اللعبة

1. نزّل التطبيق من `hardpvp.awtadlabs.com`، وسجّل دخول، واربط Roblox. Windows ممكن يقول إن البرنامج مش معروف لأنه مش متوقّع بشهادة مدفوعة: **More info** ثم **Run anyway**.
2. ادخل السيرفر ومعاك لاعب تاني، ودوس F1 ثم **Staff**.
3. من **Setup check** شغّل الفحص وانتوا واقفين بعيد عن بعض. الفحص بيعرف لوحده إذا كان `:tpc` بينقل لاعبين مع بعض، ومقاس الماب.
4. من **Maps** اقف في مكان الـ hub وسجّله، وبعدين ضيف كل ماب: اسمها وصورتها، واقف في مكان بداية كل فريق وسجّله. المابات اللي فوق مباني محتاجة تكتب الارتفاع بإيدك.
5. لما اللاعيبة كلها يبقى عندها التطبيق، من **Rules** شغّل **Kick players without the app**.

## 8. RockHard Bot

البوت بيشتغل على نفس سيرفر HARDPVP، ومن غير السطور دي مابيشتغلش خالص.

1. من لوحة Awtad رقّي سيرفر HARDPVP للخطة 2 (400 MB). الخطة 1 مش هتكفي الاتنين.
2. من [discord.com/developers/applications](https://discord.com/developers/applications) اعمل **New Application** جديدة باسم RockHard Bot، غير بتاعة تسجيل الدخول في التطبيق.
3. من **Bot** شغّل **Server Members Intent** و**Message Content Intent**، ودوس **Reset Token** وانسخ التوكن.
4. من **OAuth2** ضيف الـ redirect ده، وخد الـ **Client ID** والـ **Client Secret**:

   ```
   https://hardpvp.awtadlabs.com/api/auth/callback
   ```
5. في Discord شغّل **Developer Mode**، ودوس كليك يمين على اسم السيرفر ثم **Copy Server ID**. ابدأ بسيرفر خاص للتجربة، وبعدين غيّره للسيرفر الحقيقي.
6. ضيف السطور دي في نفس ملف `.env`. التوكن مايتبعتش في أي شات:

   ```
   BOT_DISCORD_TOKEN=
   BOT_DISCORD_CLIENT_ID=
   BOT_DISCORD_CLIENT_SECRET=
   BOT_DISCORD_GUILD_ID=
   ```
7. ارفع `deploy/index.js` الجديد مكان القديم، واعمل restart. أول مرة بتاخد دقيقة أو اتنين لأن البوت بينزل.
8. افتح `hardpvp.awtadlabs.com/dashboard` وسجّل دخول. الصفحة هتديك زرار يضيف البوت للسيرفر.
9. في Discord، من **Server Settings** ثم **Roles**، ارفع رول البوت فوق كل الرولات اللي هيديها.
10. من الداشبورد افتح **الإعداد**، راجع القايمة، وشغّله.

مفاتيح اختيارية زي تنبيهات Twitch وKick مشروحة في [bot/README.md](../bot/README.md)، وبتتكتب بنفس الطريقة: قبل اسم كل مفتاح `BOT_`.

## أيقونات الرانكات في Discord

الصور جاهزة وخلفيتها شفافة في `docs/ranks`: صورة لكل درجة، و`all.png` فيها كلهم مع بعض. ارفعهم Emojis في سيرفر Discord، أو Role icons لو سيرفرك Boost Level 2.
