# HARDPVP على Microsoft Store

المتجر بياخد نسخة تانية من نفس التطبيق، في ملف MSIX. مايكروسوفت بتوقّعه ببلاش، وهي اللي بتحدّثه.

## الفرق بين النسختين

| | النسخة من الموقع | نسخة المتجر |
|---|---|---|
| التثبيت | `-setup.exe` | `.msix` من المتجر |
| التحديث | من اللانشر | من المتجر بس. المتجر بيمنع أي طريقة تانية |
| دخول المراجعين | مش موجود | زرار **Reviewer sign-in**، وبيظهر بس لما `REVIEW_CODE` متحط على السيرفر |

نسخة المتجر بتتبني بـ `--features store`، والـ job اللي اسمه `store` في [check.yml](../.github/workflows/check.yml) بيبنيها ويثبّتها ويشغّلها مع كل push، ويسيب الملف في artifact اسمه `microsoft-store`.

## التطبيق متسجل على إنه مش لعبة

التصنيف **Social** مش **Games**. الألعاب لازم تبيع أي حاجة رقمية بدفع مايكروسوفت. والتطبيق مفيهوش بيع بفلوس ولا لينك لمكان شرا Hard Stars، وده لازم يفضل كده: لو المتجر اعتبره لعبة، يبقى برضه مطابق.

## خطواتك

1. **الحساب:** ابدأ من <https://storedeveloper.microsoft.com> بالذات، عشان التسجيل منه مجاني. اختار Individual، وهيطلب بطاقة أو باسبور وسيلفي. البلد مابتتغيرش بعد كده. حساب Individual معمول للي مش بيوزّع التطبيق كشغل تجاري. لو بيع Hard Stars بقى شغل ليه سجل، الحساب المناسب Company.
2. **الاسم:** من Apps and Games اعمل New product من نوع MSIX واحجز اسم `HARDPVP`.
3. **الهوية:** من Product management ثم Product identity انسخ التلات قيم دي وحطهم في [identity.json](../apps/desktop/src-tauri/store/identity.json): `Package/Identity/Name` و`Package/Identity/Publisher` و`Package/Properties/PublisherDisplayName`. من غيرهم Partner Center بيرفض الملف.
4. **السيرفر:** انشر إصدار فيه دخول المراجعين، وحط في `.env` على Awtad سطر `REVIEW_CODE=` وبعده رمز عشوائي 24 حرف أو أكتر، واعمل restart. ماتكتبش الرمز في GitHub.
5. **`CONTACT_EMAIL`:** اتأكد إنه متحط، وبيظهر في صفحة الخصوصية.
6. **الملف:** نزّل artifact اسمه `microsoft-store` من آخر تشغيل في GitHub Actions، وارفع الـ `.msix`.
7. **البيانات:** انقل اللي تحت، وارفع اللقطات، وابعت.

بعد الموافقة سيب `REVIEW_CODE` لو هتبعت تحديثات، لأن كل تحديث بيتراجع.

## بيانات الصفحة

| الخانة | القيمة |
|---|---|
| Category | Social |
| Price | Free |
| Privacy policy URL | `https://hardpvp.awtadlabs.com/privacy` |
| Website | `https://hardpvp.awtadlabs.com` |
| Support contact | نفس `CONTACT_EMAIL` |
| Does this product access, collect or transmit personal information? | Yes |
| Keywords (7 بالكتير) | `ranked`, `matchmaking`, `pvp`, `overlay`, `leaderboard`, `voice chat`, `gangs` |

ماتحطش `Roblox` ولا `ER:LC` في الاسم ولا الـ keywords ولا اللوجو، وماترفعش لقطات فيها صور من Roblox: دي علامات ناس تانية.

### Description (English)

```
Requires Roblox, the Emergency Response: Liberty County (ER:LC) game and a Discord account. HARDPVP is a community project. It is not made, endorsed or sponsored by Roblox Corporation, Police Roleplay Community, Discord or Microsoft.

HARDPVP brings ranked 1v1, 2v2 and 3v3 fights to the HARDPVP private server in ER:LC. It matches you with players of your level, shows the score in a window over the game, and keeps your rank.

- Find a ranked match, vote for the map and fight in rounds
- Climb the leaderboard with your rank for 1v1 and for teams
- Play with friends, join a gang and take part in events
- Talk by voice with the players near you or your team
- Make your profile yours

Fair play: after you accept the terms and the privacy policy, and while it is open, the app can look for cheats, script injectors and auto clickers on your computer, and a finding can ban your account. The privacy policy says exactly what it looks at.

Free to play.
```

### الوصف (عربي)

```
يحتاج Roblox ولعبة Emergency Response: Liberty County (ER:LC) وحساب Discord. HARDPVP مشروع من المجتمع، وليس تابعًا لشركة Roblox أو Police Roleplay Community أو Discord أو Microsoft، ولا معتمدًا منها.

HARDPVP يقدم فايتات Ranked بنظام 1v1 و2v2 و3v3 في سيرفر HARDPVP الخاص داخل ER:LC. يجمعك بلاعبين من مستواك، ويعرض النتيجة في نافذة فوق اللعبة، ويحفظ رانكك.

- ابحث عن Match، وصوّت على الماب، والعب على Rounds
- اصعد في الترتيب برانك للـ 1v1 ورانك للفرق
- العب مع أصحابك، وانضم إلى Gang، وشارك في الأحداث
- تكلم بالصوت مع القريبين منك أو مع فريقك
- خصص بروفايلك

اللعب العادل: بعد موافقتك على الشروط وسياسة الخصوصية، وطوال فتح التطبيق، يمكنه البحث في جهازك عن الغش وأدوات تشغيل السكربتات والـ Auto Clicker، وقد يؤدي العثور عليها إلى حظر حسابك. تشرح سياسة الخصوصية ما يبحث فيه بالتفصيل.

مجاني.
```

## Submission options

**runFullTrust** (بيسأل عن سببه):

```
HARDPVP is a Win32 desktop app (Rust and WebView2) packaged as MSIX. It needs full trust to find the Roblox window and keep its overlay on top of it, to receive its hotkeys while that window is in front, to receive the sign-in answer from the browser on 127.0.0.1, and to check for cheat programs after the user accepts the privacy policy. It installs no driver or service.
```

**Notes for certification** (حط الرمز مكان `<REVIEW_CODE>`):

```
HARDPVP is a companion app for ranked fights in our private server of the Roblox game "Emergency Response: Liberty County". It is not a game and sells nothing for money inside the app.

Test account: on the first screen click "Reviewer sign-in", enter <REVIEW_CODE>, then click "I accept both" for the terms and privacy policy. This is a demo account, so no Discord or Roblox account is needed.

With it you can use the leaderboard, profile, friends, gangs, events, store and settings. Playing a match needs Roblox, our game server and a second player, so it cannot be tried with the demo account.

The overlay appears only while Roblox is running. The store uses "Hard Stars", which are earned by playing; the app offers no way to buy them and links to none.

Cheat check: only after the user accepts the terms and privacy policy, the app may compare running programs and program files with a list of known cheats. Only matches are sent. It reads no document contents.

Reporting: open a player's profile and choose Report. Staff review reports. Terms: https://hardpvp.awtadlabs.com/terms
```

**Age ratings:** جاوب بالحقيقة: المستخدمين بيتكلموا مع بعض (صوت ونص في البروفايل وصور banner)، وفيه عملة جوه التطبيق بتتشري من برّه، ومفيش قمار. الشروط بتقول 13 سنة على الأقل.

## مع كل إصدار بعد كده

- ارفع الـ `.msix` الجديد. المراجعة بتاخد أيام، فالـ backend لازم يفضل شغال مع نسخة المتجر القديمة.
- لو `LEGAL_VERSION` زاد، نسخة المتجر القديمة مش هتعرف توافق على الشروط الجديدة لحد ما التحديث يتقبل.
