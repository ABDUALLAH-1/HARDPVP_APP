# تشغيل HARDPVP لأول مرة

الخطوات دي بتتعمل مرة واحدة. كل المفاتيح بتتكتب في ملف واحد اسمه `.env` على سيرفر Awtad، ومش بتتحط في GitHub ولا في أي شات.

## 1. MongoDB

1. من [cloud.mongodb.com](https://cloud.mongodb.com) اعمل Project جديد اسمه HARDPVP، وبعدين **Create cluster** واختار **Free**.
2. من **Database Access** اعمل مستخدم بباسورد، وصلاحيته **Read and write to any database**.
3. من **Clusters** دوس **Connect** ثم **Drivers** وانسخ العنوان اللي بيبدأ بـ `mongodb+srv://`، وحط الباسورد مكان `<db_password>`.
4. من **Network Access** لازم تضيف عنوان سيرفر Awtad. لو مش عارفه، كمّل باقي الخطوات وشغّل السيرفر: الـ console هيكتبلك العنوان اللي تضيفه بالظبط.

## 2. Discord

تطبيق واحد بس اسمه RockHard Bot. هو اللي بيسجّل دخول اللاعيبة في التطبيق، ويسجّل دخول الستاف في الداشبورد، وهو البوت اللي في سيرفر Discord.

1. من [discord.com/developers/applications](https://discord.com/developers/applications) اعمل **New Application** باسم RockHard Bot.
2. من **OAuth2** ضيف الاتنين redirect دول، الأول للتطبيق والتاني للداشبورد:

   ```
   https://hardpvp.awtadlabs.com/auth/discord/callback
   ```

   ```
   https://hardpvp.awtadlabs.com/api/auth/callback
   ```
3. من نفس الصفحة خد الـ **Client ID** والـ **Client Secret**.
4. من **Bot** شغّل **Server Members Intent** و**Message Content Intent**، ودوس **Reset Token** وانسخ التوكن. التوكن مايتبعتش في أي شات.
5. في Discord شغّل **Developer Mode**، ودوس كليك يمين على اسم السيرفر ثم **Copy Server ID**.
6. من **General Information** حط الـ **Terms of Service URL**: `https://hardpvp.awtadlabs.com/terms`، والـ **Privacy Policy URL**: `https://hardpvp.awtadlabs.com/privacy`. نفس الصفحتين بيغطوا التطبيق والبوت، فاستخدمهم في أي مكان تاني يطلبهم، زي Microsoft Store. ولو حد طلب صفحة لحذف البيانات: `https://hardpvp.awtadlabs.com/delete-data`.

## 3. Roblox

محتاج حساب ID verified.

1. من [صفحة OAuth 2.0 Apps](https://create.roblox.com/dashboard/credentials?activeTab=OAuthTab) اعمل **Create App**.
2. الـ category: **Account Linking Tools**. والـ permissions: `openid` و`profile` بس.
3. الـ redirect URL:

   ```
   https://hardpvp.awtadlabs.com/auth/roblox/callback
   ```
4. الـ Entry Link هو `https://hardpvp.awtadlabs.com`، والخصوصية `https://hardpvp.awtadlabs.com/privacy`، والشروط `https://hardpvp.awtadlabs.com/terms`.
5. قبل المراجعة الحد 10 لاعبين. مش محتاج تستنى: من غير Roblox OAuth اللاعب يدخل السيرفر، ويكتب اسمه في التطبيق، وتوصله جوه اللعبة رسالة `YOUR CODE : 1234` يكتب أرقامها في التطبيق. ولو الرسالة ظهرت `####`، الستاف يقدر يربطه من **Staff** ثم **Players** ثم **Link**.
6. حط الـ Client ID والـ Client Secret في `.env` باسم `ROBLOX_CLIENT_ID` و`ROBLOX_CLIENT_SECRET`، واعمل restart. بعدها زرار **Sign in with Roblox** بيظهر لوحده، والطريقة التانية بتفضل تحت **Try another way**.

## 4. ER:LC

من إعدادات السيرفر جوه اللعبة، تحت **ER:LC API**، خد الـ server key.

وبعد ما الـ backend يشتغل (الخطوة 6)، دوّر في نفس الإعدادات على **Event Webhook** وحط العنوان ده:

```
https://hardpvp.awtadlabs.com/erlc/webhook
```

ده اللي بيخلي اللاعيبة تكتب في شات اللعبة `;rank` و`;queue` و`;report` و`;link`. جرّبه بكتابة `;rank` جوه اللعبة: لازم الرد يوصل في رسالة. من غيره الـ backend بيحاول يقرا نفس الأوامر من سجل السيرفر.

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
DISCORD_GUILD_ID=
DISCORD_INVITE_URL=
CONTACT_EMAIL=
ROBLOX_CLIENT_ID=
ROBLOX_CLIENT_SECRET=
ERLC_SERVER_KEY=
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
OWNER_DISCORD_IDS=
```

`DISCORD_BOT_TOKEN` بيشغّل البوت، وبيحدّث صور وأسامي اللاعبين من Discord مرة في اليوم. `DISCORD_GUILD_ID` هو الـ Server ID بتاع سيرفر Discord، ومن غيره البوت والداشبورد مابيشتغلوش وباقي HARDPVP شغال عادي.

`DISCORD_INVITE_URL` اختياري: دعوة للسيرفر مابتنتهيش، وبتظهر في الموقع وفي إعدادات التطبيق.

`CONTACT_EMAIL` اختياري: إيميل للدعم والخصوصية، وبيظهر لأي حد في الصفحات القانونية. استخدم إيميل معمول لـ HARDPVP، مش إيميلك الشخصي.

`OWNER_DISCORD_IDS` هو الـ Discord user ID بتاع كل owner، وبينهم فاصلة. لازم يتملي: من غيره محدش يقدر يفتح صفحات الستاف ولا الداشبورد. الـ owners معاهم كل حاجة دايمًا، وهم بس اللي بيحددوا من صفحة Access كل role في Discord يقدر يعمل إيه.

بعدها restart للسيرفر. نفس الـ restart هو اللي بينزّل أي تحديث جديد للـ backend.

## 7. أول تشغيل جوه اللعبة

1. نزّل التطبيق من `hardpvp.awtadlabs.com`، وسجّل دخول، واربط Roblox. Windows ممكن يقول إن البرنامج مش معروف لأنه مش متوقّع بشهادة مدفوعة: **More info** ثم **Run anyway**.
2. ادخل السيرفر ومعاك لاعب تاني، ودوس F6 عشان تفتح صفحة الستاف. اللاعب العادي لو داس F6 مش هيحصل حاجة.
3. من **Setup check** شغّل الفحص وانتوا واقفين بعيد عن بعض. الفحص بيعرف لوحده إذا كان `:tpc` بينقل لاعبين مع بعض، ومقاس الماب.
4. من **Maps** اقف في مكان الـ hub وسجّله، وبعدين ضيف كل ماب: اسمها وصورتها، واقف في مكان بداية كل فريق وسجّله. المابات اللي فوق مباني محتاجة تكتب الارتفاع بإيدك: أرض المدن حوالي 52، فابدأ من 56 وزوّد.
5. لما اللاعيبة كلها يبقى عندها التطبيق، من **Rules** شغّل **Kick players without the app**. ومن نفس الصفحة بتحدد كام نقطة تحذير بتعمل ban، ومدته، وبعد كام يوم التحذير بيسقط.

## 8. RockHard Bot

البوت والداشبورد بيشتغلوا على نفس سيرفر HARDPVP، وبياناتهم في نفس الـ cluster في database لوحدها.

1. سيرفر Awtad لازم يكون على الخطة 2 (400 MB). الخطة 1 مش هتكفي الاتنين.
2. أول restart بعد ما تملا `.env` بياخد دقيقة أو اتنين لأن البوت بينزل.
3. افتح `hardpvp.awtadlabs.com/dashboard` وسجّل دخول. الصفحة هتديك زرار يضيف البوت للسيرفر. باقي الستاف بيدخلوا بنفس العنوان: أي حد Helper أو أعلى في سيرفر ER:LC، وموجود في سيرفر Discord، ومربوط حسابه في التطبيق.
4. في Discord، من **Server Settings** ثم **Roles**، ارفع رول البوت فوق كل الرولات اللي هيديها، ومنها رولات الـ Levels.
5. من الداشبورد افتح صفحة كل إضافة واختار الرومات والرولات بتاعتها. في **اللاعبون** رول اللي ربط حسابه، وفي **الـ Ranks** رول لكل Level وروم الترقيات. البوت مش بيدي العضو الجديد أي رول، فالرومات اللي المفروض يشوفها لازم تكون مفتوحة لـ `@everyone`.
6. افتح **اللعبة** ثم **اللاعبون**: لازم يكتب إنه مرتبط بتطبيق HARDPVP، وكام لاعب موجود في السيرفر.

المفاتيح الاختيارية مشروحة في [bot/.env.example](../bot/.env.example)، وبتتكتب في نفس ملف `.env` وقبل اسم كل مفتاح `BOT_`.

## 9. لو HARDPVP شغال عندك من قبل بتطبيقين Discord

الخطوات دي بتتعمل مرة واحدة، والترتيب مهم.

1. في صفحة تطبيق RockHard Bot في Discord Developer Portal، من **OAuth2**، ضيف الـ redirect الأول من الخطوة 2 جنب اللي موجود.
2. ارفع `deploy/index.js` الجديد مكان القديم على سيرفر Awtad. هو الملف الوحيد اللي مش بيحدّث نفسه. لو عملت restart دلوقتي كل حاجة هتفضل شغالة بالمفاتيح القديمة.
3. في `.env` انقل القيم، وبعدين امسح السطور اللي بتبدأ بـ `BOT_DISCORD_`:

   | القيمة اللي في | حطها في |
   |---|---|
   | `BOT_DISCORD_CLIENT_ID` | `DISCORD_CLIENT_ID` |
   | `BOT_DISCORD_CLIENT_SECRET` | `DISCORD_CLIENT_SECRET` |
   | `BOT_DISCORD_TOKEN` | `DISCORD_BOT_TOKEN` |
   | `BOT_DISCORD_GUILD_ID` | `DISCORD_GUILD_ID` |
4. لو فيه سطر `BOT_MONGODB_URI` امسحه: البوت بقى بياخد `MONGODB_URI`. لو كان عنوان cluster تاني، انقل الـ database اللي اسمها `rockhard` للـ cluster بتاع HARDPVP الأول، وإلا إعدادات البوت هتبدأ من جديد.
5. اعمل restart. حسابات اللاعيبة بتفضل زي ما هي، لأن الـ Discord user ID واحد في كل التطبيقات.
6. جرّب تسجيل الدخول في التطبيق وفي الداشبورد، وبعدها تقدر تمسح تطبيق Discord القديم.
7. من الداشبورد شغّل **اللاعبون** و**الـ Ranks** من **اللعبة**، واختار الرولات من صفحة كل واحدة.

## أيقونات الرانكات في Discord

الصور جاهزة وخلفيتها شفافة في `docs/ranks`: صورة لكل درجة، و`all.png` فيها كلهم مع بعض. ارفعهم Emojis في سيرفر Discord، أو Role icons لو سيرفرك Boost Level 2.
