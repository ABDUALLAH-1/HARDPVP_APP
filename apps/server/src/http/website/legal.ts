import type { Links } from '@hardpvp/shared';
import { documentOf, escape, footer, wordmark } from './pages.ts';

/** Changes with every change of what the texts mean, never on its own. */
const UPDATED = '1 January 2027';

/** Where people reach whoever runs HARDPVP. The email is optional, because the host may not have one set. */
export interface Contact {
  links: Links;
  email?: string | undefined;
}

/** The ids are part of addresses that are given to Discord, Roblox and Microsoft, so they stay the same. */
interface Section {
  id: string;
  title: string;
  body: string;
}

const PAGES = [
  ['/privacy', 'Privacy Policy'],
  ['/terms', 'Terms of Service'],
  ['/delete-data', 'Delete your data'],
] as const;

const style = `<style>
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:24px;background:#000}
body{margin:0;color:#fff;font:400 17px/1.65 Saira,system-ui,sans-serif;-webkit-font-smoothing:antialiased;color-scheme:dark}
a{color:var(--ice)}
a:focus-visible{outline:3px solid #fff;outline-offset:4px}
header,main,footer{padding-inline:max(24px,calc((100% - 1120px)/2))}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px 40px;padding-block:28px}
header svg{display:block;width:170px;height:auto}
header nav{display:flex;flex-wrap:wrap;gap:6px 26px}
header nav a{color:rgb(255 255 255/.75);text-decoration:none;padding:4px 0}
header nav a:hover{color:#fff}
header nav a[aria-current]{color:#fff;box-shadow:0 2px var(--ice)}
.intro{padding-block:56px 44px;max-width:72ch}
h1{font-size:clamp(36px,5vw,56px);line-height:1.05;font-weight:780;font-stretch:112%;margin:0 0 14px;text-wrap:balance}
.intro p{margin:0 0 10px;color:rgb(255 255 255/.85)}
.intro .date{color:rgb(255 255 255/.65);font-size:15px}
.short{background:#fff;color:#000;padding:26px 30px;margin:0 0 56px}
.short a{color:var(--deep)}
.short h2{margin:0 0 8px;font-size:21px}
.short ul{margin:0;padding-left:20px;columns:2;column-gap:48px}
.short li{break-inside:avoid;margin-bottom:6px}
.doc{display:grid;grid-template-columns:230px minmax(0,1fr);gap:64px;padding-bottom:80px}
.toc{position:sticky;top:24px;align-self:start;max-height:calc(100vh - 48px);overflow:auto;font-size:15px}
.toc ol{list-style:none;margin:0;padding:0}
.toc a{display:block;padding:5px 0;color:rgb(255 255 255/.7);text-decoration:none;line-height:1.35}
.toc a:hover{color:#fff}
section{border-top:1px solid rgb(255 255 255/.18);padding:26px 0 18px}
section h2{font-size:25px;line-height:1.2;font-weight:720;margin:0 0 10px}
section h3{font-size:18px;margin:22px 0 4px}
section p,section li,td{color:rgb(255 255 255/.82)}
section p,section ul,section ol{max-width:70ch;margin:0 0 14px}
section li{margin-bottom:6px}
strong,th{color:#fff;font-weight:650}
.wide{overflow-x:auto;margin-bottom:14px}
table{border-collapse:collapse;width:100%;min-width:480px;font-size:16px;line-height:1.5}
th,td{text-align:left;vertical-align:top;padding:11px 20px 11px 0;border-bottom:1px solid rgb(255 255 255/.14)}
tbody th{width:32%}
.pages{list-style:none;padding:0;margin:0 0 72px}
.pages li{border-top:1px solid rgb(255 255 255/.18);padding:24px 0}
.pages li>a{font-size:25px;font-weight:720}
.pages h2{font-size:25px;line-height:1.65;margin:0}
.pages p{margin:4px 0 0;max-width:70ch;color:rgb(255 255 255/.82)}
footer{padding-block:28px 48px;color:rgb(255 255 255/.7);font-size:15px;border-top:1px solid rgb(255 255 255/.18)}
footer nav{display:flex;flex-wrap:wrap;gap:8px 24px}
@media(max-width:860px){.doc{display:block}.toc{position:static;max-height:none;margin-bottom:36px}.short ul{columns:1}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{body{background:#fff;color:#000}header nav,.toc,footer nav{display:none}.doc{display:block}section p,section li,td,th,strong,.intro p,.intro .date{color:#000}a{color:#000}}
</style>`;

const document = (path: string, title: string, about: string, body: string, { links }: Contact): string =>
  documentOf(
    `${title} | HARDPVP and RockHard Bot`,
    style,
    `<header><a href="/" aria-label="HARDPVP, home">${wordmark}</a><nav aria-label="Legal">${PAGES.map(
      ([href, name]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${name}</a>`,
    ).join('')}</nav></header><main>${body}</main>${footer(links)}`,
    about,
  );

const policy = (path: string, title: string, about: string, intro: string, short: string[], sections: Section[], contact: Contact): string =>
  document(
    path,
    title,
    about,
    `<div class="intro"><h1>${title}</h1><p class="date">Last updated: ${UPDATED}</p>${intro}</div>
<div class="short"><h2>In short</h2><ul>${short.map((line) => `<li>${line}</li>`).join('')}</ul></div>
<div class="doc"><nav class="toc" aria-label="On this page"><ol>${sections.map(({ id, title }) => `<li><a href="#${id}">${title}</a></li>`).join('')}</ol></nav>
<div>${sections.map(({ id, title, body }) => `<section id="${id}"><h2>${title}</h2>${body}</section>`).join('\n')}</div></div>`,
    contact,
  );

const list = (...items: string[]): string => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const table = (head: [string, string], rows: [string, string][]): string =>
  `<div class="wide"><table><thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${rows
    .map(([name, text]) => `<tr><th scope="row">${name}</th><td>${text}</td></tr>`)
    .join('')}</tbody></table></div>`;

const reach = ({ links, email }: Contact): string => {
  const server = links.discord ? `<a href="${escape(links.discord)}">HARDPVP Discord server</a>` : 'HARDPVP Discord server';
  const staff = `message the staff on the ${server}`;
  return email ? `write to <a href="mailto:${escape(email)}">${escape(email)}</a> or ${staff}` : staff;
};

const SERVICES = `<ul>
<li><strong>The HARDPVP app</strong> for Windows, with its launcher and overlay.</li>
<li><strong>The HARDPVP game server</strong>, a private server in Emergency Response: Liberty County (ER:LC) on Roblox.</li>
<li><strong>RockHard Bot</strong>, the Discord bot of the HARDPVP Discord server, and its staff dashboard.</li>
<li><strong>The HARDPVP website</strong>, including these pages.</li></ul>`;

export const legalPage = (contact: Contact): string =>
  document(
    '/legal',
    'Legal',
    'The Privacy Policy, the Terms of Service and how to delete your data, for the HARDPVP app and RockHard Bot.',
    `<div class="intro"><h1>Legal</h1><p>One set of documents covers everything we run:</p>${SERVICES}</div>
<ul class="pages">
<li><a href="/privacy">Privacy Policy</a><p>What we collect, why, who sees it, how long we keep it and what you can ask of us.</p></li>
<li><a href="/terms">Terms of Service</a><p>The rules for playing, for using RockHard Bot, and what you can expect from us.</p></li>
<li><a href="/delete-data">Delete your data</a><p>How to have your HARDPVP account and data removed, and how to disconnect Discord and Roblox.</p></li>
<li><h2>Contact</h2><p>For anything about these documents, ${reach(contact)}.</p></li></ul>`,
    contact,
  );

export const privacyPage = (contact: Contact): string =>
  policy(
    '/privacy',
    'Privacy Policy',
    'What the HARDPVP app, website and game server and RockHard Bot collect, why, who sees it, how long it is kept and how to delete it.',
    `<p>This policy explains what happens to your data when you use the HARDPVP app, website and game server, or RockHard Bot.</p>`,
    [
      'We collect what is needed to run fair, ranked matches, and nothing for advertising.',
      'We never sell your data, and we do not use it to train AI models.',
      'We never see your Discord or Roblox password, and we do not ask for your email address.',
      'Voice is live only. We do not record it.',
      'The app does not read the memory of Roblox, your files or your screen.',
      'You can ask for your data, or have it <a href="/delete-data">deleted</a>, at any time.',
    ],
    [
      {
        id: 'who',
        title: 'Who we are and what this covers',
        body: `<p>HARDPVP is an independent community project. In this policy “we” means the owner and staff who run HARDPVP, who decide how the data described here is used. The policy covers:</p>${SERVICES}
<p>It does not cover Discord, Roblox, ER:LC or Microsoft themselves. They have their own privacy policies for what they do with your data.</p>
<p>To reach us about privacy, ${reach(contact)}.</p>`,
      },
      {
        id: 'app',
        title: 'What the app and game server collect',
        body: `<h3>When you sign in with Discord</h3><p>We ask Discord only for the <strong>identify</strong> permission. From it we keep your Discord user ID, username, display name and avatar. We do not get your email address, your messages or your list of servers.</p>
<h3>When you link Roblox</h3><p>If you sign in with Roblox, we ask only for the <strong>openid</strong> and <strong>profile</strong> permissions. You can also link with a code: we send you one inside the game, or you type one there. Either way we keep your Roblox user ID, username, display name, a link to the picture of your avatar, and when you linked it. We cannot buy, trade, post or change anything on your Roblox account.</p>
<p>The access keys that Discord and Roblox give us for signing in to the app are used once and are not stored.</p>
<h3>When you play</h3>${table(
          ['Data', 'What it is for'],
          [
            ['Account', 'Your player number, when you joined and when you were last seen. Used to run your account.'],
            ['Matches', 'Players, map, rounds, kills, deaths, result and times. Used for your match history, statistics and ranks.'],
            ['Ranks and statistics', 'Bars, ranks, wins, losses, kills and streaks, and a skill number worked out from your ranked matches that is not shown to players. Used for matchmaking and leaderboards.'],
            ['Kill records', 'Who killed whom in the game server and when. ER:LC reports every kill there, so this includes the Roblox user ID of people who do not have the app.'],
            ['Your look', 'The panels, banners, fonts, colors and frames you have and use, your membership and when it ends, and a banner picture if you upload one. Shown to other players.'],
            ['Profile text, friends and blocks', 'What you write on your profile, your friends and friend requests, and the players you blocked. They are not told.'],
            ['A code for your computer', 'Each time the app starts, it sends a scrambled code made from the ID of your Windows installation. The ID itself never leaves your computer, and the code cannot be turned back into it. If a banned player used the same computer, staff get a report to look at. Nobody is banned by this alone, because people share computers.'],
            ['Cheats found on your computer', 'If the app finds a cheat, a script injector or an auto clicker: which one, the name of its file, the folder it is in, a fingerprint of the file, and whether it is running, lies on the computer or was opened there before. If it finds none, nothing about your programs or files is sent.'],
            ['Clicks no hand can make', 'If the left mouse button is clicked like a machine while you play: how many clicks, how fast, and whether a program or the mouse made them. Ordinary clicks are never sent.'],
            ['Gangs, events, missions and badges', 'The gang you are in or were invited to, its points and gang wars, the events you signed up for, your progress in the missions of the week, and whether you were Player of the Week.'],
            ['Hard Stars', 'Your balance, what you earned, bought and spent, and what staff added or took back with their reason or order number. HARDPVP never sees your card or payment details.'],
            ['Fair play', 'Queue delays, warnings, kicks and bans with their reason, length, links to evidence and the staff member who gave them, kills in places where killing is not allowed, notes that staff write about a player, and a log of what staff did.'],
            ['Reports and appeals', 'Who sent it, who it is about, what was written, a link to a video if you add one, the match it is about and what staff decided. HARDPVP also makes a report by itself when results or kills look unusual, or when the app on your computer seems to have been changed. It punishes nobody for that: staff look at it and decide. The exceptions are cheats found on your computer, clicks no hand can make and moves in the game that nobody can make, which <a href="#automatic-bans">ban automatically</a>.'],
            ['Game server log', 'Who joined and left the game server, who asked for a moderator, and which commands staff used there. ER:LC reports this for everyone on it, so it includes the Roblox name and user ID of people who do not have the app.'],
            ['Bans before you join', 'Staff can ban a Roblox account from the game server, or from one of its teams, although it never used the app. We keep its Roblox name and user ID, the reason and who did it.'],
            ['Your Roblox account when you link it', 'We may look up how old it is and whether it is in our Roblox group, because owners can ask for both. We do not store the answer.'],
            ['If you are on the staff team', 'When you worked and took breaks, whether you moved while working, the days you were away and why, your staff ranks, marks against you with their reason, and what players wrote about you.'],
            ['Feedback about staff', 'The stars and the text you give a staff member, with your name. Only staff who manage feedback see who wrote it.'],
          ],
        )}
<h3>Used live and not stored in our database</h3>${list(
          '<strong>Your Discord profile.</strong> While you are in the game server, the app tells the Discord on your own computer what you play, your rank and when you joined. Discord shows it on your profile to whoever can see it there. You can turn this off in the settings of the app.',
          '<strong>Your position and team in the game server.</strong> ER:LC reports them for everyone on it. We use them to run matches, to decide who is close enough to hear you, and to help staff.',
          '<strong>What you type in the game after a semicolon</strong>, such as ;rank or ;report. We read it to answer you. Only a report you send that way is kept.',
          '<strong>Your voice</strong>, described <a href="#voice">below</a>.',
          '<strong>Whether you are online, searching or in a match</strong>, so your friends can see it.',
          '<strong>Your IP address.</strong> Every internet service receives it. We use it for a short time in memory to stop floods of requests.',
        )}`,
      },
      {
        id: 'your-computer',
        title: 'What the app does on your computer',
        body: list(
          '<strong>It finds the Roblox window</strong> by looking at open windows and the names of their programs, so the overlay can sit on top of it. This is not sent to us.',
          '<strong>It listens for the keys you chose</strong> for the menu and for talking, only while the game is in front. It also looks at where the mouse is and whether a mouse button is held, so clicks reach the right window. It does not record what you type.',
          '<strong>It looks at the rhythm of your clicks.</strong> Once you have accepted this policy, and only while the game is in front, it notes when the left mouse button is pressed and let go. It keeps the last few clicks in memory to notice auto clickers and macros, and never where you clicked.',
          '<strong>It looks for cheats.</strong> Once you have accepted this policy, and while the app is open, it checks which programs are running and looks for program files in the folders of your Windows account, the folders where programs are installed (Program Files and AppData), and your other drives and USB sticks. It also reads the list Windows keeps of programs you opened. It compares the names of program files, the maker’s details inside them and, for some, a fingerprint of the file with a list of known cheats, script injectors and auto clickers. It also looks for the folders such tools create. Only a match is sent to us.',
          '<strong>It does not</strong> open your documents, pictures, videos or messages, even when they are in a folder it goes through. It does not inject code into Roblox, read its memory, change its files, or take screenshots.',
          '<strong>It reads the ID of your Windows installation</strong> and sends us only a scrambled code made from it, to notice when a banned player comes back on another account.',
          '<strong>It keeps on your computer</strong> your sign-in, encrypted for your Windows account, and your settings, such as keys and volumes.',
          '<strong>It looks for updates</strong> on GitHub, where our releases are. GitHub receives your IP address when it does, and when you download the app.',
        ),
      },
      {
        id: 'voice',
        title: 'Voice and your microphone',
        body: `<p>Voice is part of the app and you can turn it off in its settings. Then nobody hears you and you hear nobody.</p>${list(
          'Outside a match, players close to you in the game can hear you. In a match, only your own team can.',
          'With push to talk, sound is sent only while you hold the key. With an open microphone, it is sent whenever voice is connected. While you are not talking, the app may keep the microphone ready without sending sound.',
          'Sound is passed on live by our voice provider, LiveKit. We do not record, store or write down what you say. Other players could record what they hear on their own computers, which we cannot prevent.',
        )}`,
      },
      {
        id: 'rockhard-bot',
        title: 'What RockHard Bot collects',
        body: `<p>RockHard Bot works only in the HARDPVP Discord server.</p>${table(
          ['Data', 'What it is for'],
          [
            ['Messages in the server', 'The bot reads new messages in channels it can see, to answer commands and to run the trap channel. It does not store them.'],
            ['Commands you use', 'Your Discord user ID and name, the command, and the start of what you wrote after it (at most 120 characters in all). Used by staff to find mistakes and misuse.'],
            ['Members and roles', 'Used live to give the right roles and to check who may do what. HARDPVP is told who has a role that opens staff pages, and keeps that only while it runs.'],
            ['Linked players', 'If you use the app with the same Discord account, the bot gets your player number, Roblox name and ranks. It can give you roles, change your name in the server to your Roblox name with your clan tag and ID, announce a new level, and show your ranks when someone asks. It keeps which roles it gave you and your highest level.'],
            ['The trap channel', 'A channel that catches hacked accounts. If it is on and you write in it, the bot deletes your messages of the last day, removes you from the server and shows staff your name and the start of the message. You can join again.'],
            ['Notifications you ask for', 'Your Discord user ID, which notifications you picked and when each was last sent, so that the bot can tell you by DM. Picking nothing deletes it.'],
            ['Suggestions and votes', 'What you suggest, your Discord user ID on it and on the votes you give to suggestions and sessions, and what staff decided. Everyone in the channel sees the suggestion.'],
            ['What staff save', 'Messages, custom commands and settings made on the dashboard.'],
          ],
        )}
<h3>The staff dashboard</h3><p>If you sign in to the dashboard, we ask Discord only for the <strong>identify</strong> permission. We keep your Discord user ID, username, display name and avatar, and the encrypted access keys from Discord, until the sign-in ends. We also keep the language you choose and a log of the changes staff make.</p>`,
      },
      {
        id: 'website',
        title: 'The website and cookies',
        body: `<p>The public website sets no cookies and has no advertising, analytics or trackers. Its typeface is loaded from Google Fonts, so Google receives your IP address when you open a page.</p>
<p>The staff dashboard uses two cookies, and both are needed for it to work: one protects the sign-in and lasts ten minutes, the other keeps you signed in for up to seven days. It also remembers your language in your browser.</p>`,
      },
      {
        id: 'why',
        title: 'Why we may use your data',
        body: `<p>Where the law asks for a legal reason, such as in the European Union and the United Kingdom, these are ours:</p>${list(
          '<strong>To give you what you asked for:</strong> your account, matches, ranks, friends, voice and the commands you use.',
          '<strong>Our legitimate interest</strong> in fair matches, a safe community and a service that works: kill records, warnings, bans, reports, the code for your computer, the search for cheats, the game server log, staff notes and logs, and protection against floods.',
          '<strong>Your permission</strong> for your microphone. You take it back by turning voice off.',
          '<strong>The law,</strong> when it requires us to keep or hand over something.',
        )}
<p>If the law where you live asks for your permission before an app looks at your computer, you give it when you accept this policy in the app. You take it back by asking us or by uninstalling the app, and then you cannot play matches.</p>
<p>We use data from Discord and Roblox only for the features described here. We do not use it to build advertising profiles.</p>
<p>Matchmaking, ranks and queue delays are worked out automatically from your matches. Warnings are given by staff, and enough of them lead to a ban for a set time automatically. All of this only affects play inside HARDPVP, and you can ask staff to look at it.</p>
<h3 id="automatic-bans">Automatic bans</h3><p>If the app finds a cheat, a script injector or an auto clicker on your computer, running or not, if you click in a way no hand can, or if the game server reports moves that nobody can make, your account can be banned for good automatically. A program that was only opened before leads to a report and never to a ban by itself. Staff look at every such ban. If you think it is wrong, send an appeal in the app, and a person decides.</p>`,
      },
      {
        id: 'who-sees',
        title: 'Who can see your data',
        body: `<h3>Other players and members</h3><p>Signed-in players can see your Roblox name and avatar, Discord display name and picture, player number, profile text, the look of your profile, gang, badges, ranks, statistics, match history, the events you signed up for, your running match with its score, whether you are online or in a match, and whether you are banned. Your ranks can also be shown in our Discord server. A banner picture you upload can also be opened by anybody who has its address, without signing in. You can see your own warnings. The person you report is not told who reported them.</p>
<h3>Staff</h3><p>Staff see what they need for their role. That can include your position in the game server, your Discord user ID and username, your warnings and bans, staff notes, reports by and about you, your appeals, and the game server log. RockHard Bot can also write what happens in the game server, such as kills, calls for staff, commands and punishments, and what happens in the app, such as sign-ins, account linking, searches, match results, gangs, event sign-ups, Store purchases and staff actions, in channels of our Discord server that the owner chooses. Staff see the work times and days away of the whole staff team.</p>
<h3>Companies that help us run HARDPVP</h3>${table(
          ['Company', 'What it does'],
          [
            ['Awtad Labs', 'Hosts our servers.'],
            ['MongoDB Atlas', 'Holds our database.'],
            ['LiveKit', 'Passes on live voice. It receives your voice, IP address, account ID and shown name.'],
            ['Discord', 'Sign-in, and everything RockHard Bot does.'],
            ['Roblox', 'Sign-in, names and avatars.'],
            ['ER:LC (Police Roleplay Community)', 'Runs the game. We send it commands with Roblox names, for example to refresh, move or remove a player.'],
            ['GitHub', 'Holds the downloads and updates of the app.'],
            ['Google Fonts', 'Provides the typeface of the website.'],
            ['Microsoft', 'Provides the Windows component that shows the app, and the Microsoft Store if you install the app from there.'],
          ],
        )}
<p>We do not sell or rent your data, and we give none to advertisers or data brokers. We share it beyond this list only when the law requires it, to protect someone from harm, or with whoever takes over HARDPVP under the same promises. We would tell you about that first.</p>
<p>These companies may process data in countries other than yours, under their own safeguards.</p>`,
      },
      {
        id: 'how-long',
        title: 'How long we keep it',
        body: `${table(
          ['Data', 'Kept'],
          [
            ['Account, ranks, matches, friends, gang, events', 'Until you ask us to delete your account.'],
            ['Hard Stars', 'Your balance and what you bought, spent or were given: until your account is deleted. Single amounts earned by playing: 180 days.'],
            ['Banner picture you upload', 'Until you delete or replace it, or staff remove it. One that was reported stays until staff have looked at the report.'],
            ['Kill records', '30 days. The totals in your statistics stay with your account.'],
            ['Game server log', '30 days.'],
            ['The code for your computer', 'One year after you last opened the app there.'],
            ['Cheats and clicks found on your computer', 'With the report about it, until your account is deleted.'],
            ['Staff log of the app', '90 days.'],
            ['Kicks, team bans and bans of accounts without the app', 'Until you ask us to delete them, but at least as long as the ban lasts.'],
            ['Work times, days away, marks and feedback of staff', 'Until the account of the staff member is deleted.'],
            ['What RockHard Bot wrote in a Discord channel', 'Until staff delete the message.'],
            ['Warnings, staff notes, reports and appeals', 'Until your account is deleted. A warning stops counting long before that, normally after 30 days.'],
            ['Sign-in to the app', 'Until you sign out, or 60 days without using it.'],
            ['Sign-in to the dashboard', 'Until you sign out, or about 7 days.'],
            ['Bot command and dashboard logs', 'Until staff remove them or you ask us to delete yours.'],
            ['Roles and highest level kept by the bot', 'While your accounts are linked. Ask us and we delete them.'],
            ['Bans', 'As long as the ban lasts, and afterwards until your account is deleted.'],
            ['Everything the bot keeps about a server', 'Deleted 30 days after the bot is removed from that server, except sign-ins and language choices, which are not tied to a server.'],
          ],
        )}`,
      },
      {
        id: 'your-rights',
        title: 'Your choices and rights',
        body: `<p>Wherever you live, you can ask us to:</p>${list(
          'tell you what we have about you and give you a copy,',
          'correct something that is wrong,',
          'delete your account and data, as described on <a href="/delete-data">Delete your data</a>,',
          'stop or limit a use of your data that you object to.',
        )}
<p>To ask, ${reach(contact)}. We answer within 30 days, and it is free. We check that the account is yours, normally by having you write from the Discord account you use with HARDPVP. We never ask for a password.</p>
<p>You can also complain to the data protection authority of your country. You are never treated worse for using your rights.</p>`,
      },
      {
        id: 'children',
        title: 'Children',
        body: `<p>HARDPVP and RockHard Bot are not for children under 13, or under the higher age that your country requires for using Discord. We do not knowingly keep their data. If you are a parent or guardian and think your child has an account here, contact us and we delete it.</p>`,
      },
      {
        id: 'security',
        title: 'How we protect it',
        body: `<p>Connections to HARDPVP are encrypted. App sign-ins are stored in our database only in a scrambled form that cannot be used to sign in, and the dashboard’s Discord access keys are encrypted. Staff can only do what their role allows. No service is perfectly secure. If something happens that puts your data at risk, we tell the people affected, and the platforms and authorities where that is required.</p>`,
      },
      {
        id: 'changes',
        title: 'Changes to this policy',
        body: `<p>When what we do changes, we change this page and its date. We announce important changes on the HARDPVP Discord server before they apply.</p>`,
      },
      { id: 'contact', title: 'Contact', body: `<p>For questions or requests about privacy, ${reach(contact)}.</p>` },
    ],
    contact,
  );

export const termsPage = (contact: Contact): string =>
  policy(
    '/terms',
    'Terms of Service',
    'The rules for using the HARDPVP app, website and game server and RockHard Bot.',
    `<p>These terms are the agreement between you and HARDPVP. By using the HARDPVP app, website or game server, or RockHard Bot, you agree to them and to the rules of the HARDPVP Discord server. If you do not agree, please do not use them.</p>`,
    [
      'HARDPVP is free to play. Hard Stars can be bought, but never buy ranks. Nothing in HARDPVP has a cash value, and betting is not allowed.',
      'You need to be at least 13 and use your own accounts.',
      'No cheating, no fixed matches, no harassment.',
      'Staff can correct results and remove players who break the rules. You can ask them to look again.',
      'We are not Roblox, Discord, Microsoft or Police Roleplay Community.',
      'We do our best to keep things running, but cannot promise it.',
    ],
    [
      { id: 'services', title: 'What these terms cover', body: `<p>“HARDPVP”, “we” and “us” mean the owner and staff who run HARDPVP. The terms cover:</p>${SERVICES}` },
      {
        id: 'who-can-use',
        title: 'Who can use HARDPVP',
        body: list(
          'You must be at least 13, or older if your country requires a higher age for using Discord.',
          'If you are not yet an adult where you live, a parent or guardian must agree to these terms for you.',
          'You need your own Discord and Roblox accounts in good standing, and must follow the rules of both.',
          'One person has one HARDPVP account. Do not share, sell or trade it, and do not use another account to get around a ban.',
          'You are responsible for what happens on your account. Tell us if you think someone else is using it.',
        ),
      },
      {
        id: 'fair-play',
        title: 'Play fair and treat people well',
        body: `<p>You may not:</p>${list(
          'use cheats, exploits, macros or altered versions of the app, or help others do so,',
          'agree on results, lose on purpose, or play on someone else’s account to move ranks,',
          'harass, threaten or bully anyone, or use hate speech, by voice, text or profile,',
          'share sexual content, private information about others, or anything illegal,',
          'pretend to be staff or another person,',
          'attack, overload or get around the protection of our services, or collect data from them automatically,',
          'use HARDPVP for betting, scams, advertising or spam.',
        )}<p>The rules of Roblox, Discord and ER:LC apply here too. If you find a security problem, please tell us privately and do not use it.</p>
<p><strong>The app looks for cheats.</strong> It checks running programs, program files on your computer and the rhythm of your clicks for cheats, script injectors, auto clickers and macros, as the <a href="/privacy#your-computer">privacy policy</a> describes. Having one on the computer you play on, even when it is not running, leads to a permanent ban automatically. Staff review it, and you can appeal in the app.</p>`,
      },
      {
        id: 'matches',
        title: 'Matches, ranks and events',
        body: `<p>The app decides rounds and results from what ER:LC reports. Reports can be late or wrong, so staff may replay a round, cancel a match, or correct a result or rank. Leaving matches can cost you the match and make you wait before you can search again.</p>
<p>The game server may remove players who do not have the app open. We may change the rules of matches, ranks and maps to keep them fair.</p>`,
      },
      {
        id: 'app',
        title: 'The app',
        body: `<p>We give you a personal, free licence to install and use the app on your Windows computers for playing in HARDPVP. It cannot be passed on, and it ends when these terms end for you. Do not sell the app, pass on altered versions of it, or take it apart to cheat, except where the law gives you that right.</p>
<p>The app shows a window over Roblox. It does not inject code into Roblox or change its files. It is not made or checked by Roblox, so we cannot promise how Roblox treats it. The app tells you about new versions, and an old version may stop working.</p>
<p>If you got the app from the Microsoft Store, Microsoft’s terms for the store apply as well. HARDPVP, not Microsoft, is responsible for the app and its support.</p>`,
      },
      {
        id: 'rockhard-bot',
        title: 'RockHard Bot and the dashboard',
        body: `<p>RockHard Bot serves the HARDPVP Discord server. It can give and remove roles, change your name in the server to your Roblox name, post messages, and remove accounts that write in the trap channel. Do not flood it with commands or try to make it do something it should not.</p>
<p>The dashboard is for staff who were given access. Staff may use what they see there only for running HARDPVP, and their changes are logged.</p>`,
      },
      {
        id: 'your-content',
        title: 'What you write and say',
        body: `<p>What you write in your profile, say in voice or upload as a picture stays yours. Only upload pictures you are allowed to use, and nothing sexual, hateful or violent. You allow us to show and pass it on to others as far as HARDPVP needs that to work. You are responsible for it, and we may remove anything that breaks these terms. How we handle your data is in the <a href="/privacy">Privacy Policy</a>.</p>`,
      },
      {
        id: 'bans',
        title: 'Warnings, bans and appeals',
        body: `<p>If you break these terms, staff may warn you, make you wait, change your rank, or ban you for a time or for good. A ban from the game and a ban from the Discord server are separate, and one does not always mean the other.</p>
<p>Warnings carry points. Enough points within a set time lead to a ban from the game automatically. You can see your warnings in the app.</p>
<p>If you are banned from the game, you can appeal once per ban in the app. If you think any other decision is wrong, ${reach(contact)}. Say who you are and what happened, and we look at it again.</p>`,
      },
      {
        id: 'no-money',
        title: 'Free to play, Hard Stars and money',
        body: `<p>HARDPVP and RockHard Bot are free to use. Ranks, bars, statistics and roles are not property, have no cash value, and cannot be bought, sold or exchanged. Betting on matches, with money, Robux, Hard Stars or items, is not allowed. If an event has a prize worth money, its own terms will be shown first.</p>
<p>Hard Stars are the currency inside HARDPVP. You earn them by playing, and you can buy more with money if you want to. They pay for things inside HARDPVP, such as creating a gang, drawing a shorter ID, a membership or changing how your profile looks, and never for ranks, wins or kills.</p>
${list(
  'Hard Stars are not money. They cannot be paid out, sold or passed to another player.',
  'You pay in a separate store with its own terms and its own refunds. If you are under 18, ask a parent or guardian before you pay.',
  'Staff add what you bought after they check the order. If it does not arrive, contact us with the order number.',
  'If a payment is returned to you, we take the Hard Stars back, even if that brings your balance below zero. Until it is above zero, you cannot buy anything with them.',
  'A membership lasts the number of days shown when you get it and never renews by itself.',
  'Hard Stars you spent are not given back, for example when a gang closes. The rights that the law gives you as a buyer stay as they are.',
  'We may change prices and what playing gives. That never changes what you already bought.',
)}`,
      },
      {
        id: 'others',
        title: 'Other services, and not official',
        body: `<p>HARDPVP depends on Roblox, ER:LC, Discord and other companies. We do not control them, and they can change or stop at any time. Your use of them is between you and them.</p>
<p>HARDPVP is a community project. It is not made, endorsed or sponsored by Roblox Corporation, Police Roleplay Community, Discord or Microsoft. Their names and marks belong to them.</p>`,
      },
      {
        id: 'our-rights',
        title: 'What belongs to us',
        body: `<p>The HARDPVP and RockHard Bot names, logo, rank art, design and software belong to HARDPVP or to the people who let us use them. Screenshots, videos and streams of your matches are welcome. Please do not make it look as if we made or support something we did not.</p>`,
      },
      {
        id: 'no-promise',
        title: 'No guarantee',
        body: `<p>We provide HARDPVP and RockHard Bot as they are and as available. As far as the law allows, we do not promise that they are always there, free of mistakes, or fit for a certain purpose, or that ranks, statistics and messages are never lost.</p>`,
      },
      {
        id: 'liability',
        title: 'What we are liable for',
        body: `<p>As far as the law allows, we are not liable for indirect losses, for lost progress, ranks, data or accounts, or for what other players or other companies do.</p>
<p>Nothing here limits liability that the law does not let us limit, such as for harm caused on purpose or by gross negligence, or takes away rights you have as a consumer.</p>`,
      },
      {
        id: 'ending',
        title: 'Stopping',
        body: `<p>You can stop at any time: uninstall the app, leave the Discord server, and <a href="/delete-data">ask us to delete your data</a>. We may end or pause your access if you break these terms or the law, or if a platform we depend on requires it. We may also change or close HARDPVP, and will say so in advance where we can.</p>`,
      },
      {
        id: 'changes',
        title: 'Changes to these terms',
        body: `<p>We may change these terms. The new version and its date appear here, and we announce important changes on the HARDPVP Discord server before they apply. If you keep using HARDPVP after that, you accept them.</p>`,
      },
      {
        id: 'disputes',
        title: 'Law and disagreements',
        body: `<p>Please talk to us first. Most problems can be solved that way. Otherwise the law of the place where the owner of HARDPVP lives applies, together with the consumer protection you have where you live. If one part of these terms turns out not to be valid, the rest still applies.</p>`,
      },
      { id: 'contact', title: 'Contact', body: `<p>For help with the app or the bot, or questions about these terms, ${reach(contact)}.</p>` },
    ],
    contact,
  );

export const deleteDataPage = (contact: Contact): string =>
  policy(
    '/delete-data',
    'Delete your data',
    'How to delete your HARDPVP account and the data that the app and RockHard Bot keep about you.',
    `<p>You can have your account in the HARDPVP app, and what RockHard Bot keeps about you, deleted at any time. It is free and you do not need to give a reason.</p>`,
    [
      'Send us one message with your player number.',
      'We delete your data within 30 days and tell you when it is done.',
      'Deleting is final. Ranks and statistics cannot be brought back.',
      'Uninstalling the app or leaving Discord does not delete your account.',
    ],
    [
      {
        id: 'ask',
        title: 'How to ask',
        body: `<ol><li>To start, ${reach(contact)}.</li>
<li>Say that you want your data deleted, and give your player number (such as #507) or your Roblox username.</li>
<li>We check that the account is yours, normally by having you write from the Discord account you use with HARDPVP. We never ask for a password.</li>
<li>We delete your data within 30 days and tell you when it is done.</li></ol>
<p>You can also ask us to delete only a part, such as your Roblox link or your command log. If you never had the app, but played in our game server or used the bot, you can ask with your Roblox username or Discord user ID.</p>`,
      },
      {
        id: 'deleted',
        title: 'What we delete',
        body: list(
          'Your HARDPVP account: your Discord and Roblox details, profile text, ranks and statistics, the players you blocked and the codes for your computers.',
          'What you have from the store and the banner picture you uploaded.',
          'Your Hard Stars and their history. They cannot be paid out or brought back.',
          'Your friends list, friend requests, gang membership, event sign-ups and sign-ins.',
          'Warnings, kicks and notes about you, and your reports and appeals.',
          'If you were on the staff team: your work times, days away, staff ranks and marks. Feedback you gave or got.',
          'Your name, picture and account ID in saved matches. The result stays in the history of the others who played.',
          'What RockHard Bot keeps about you: the record of your roles and highest level, your command log, dashboard sign-in and language.',
        ),
      },
      {
        id: 'kept',
        title: 'What may stay for a while',
        body: list(
          'If you are banned, your Discord and Roblox user IDs, the reason and the length of the ban, for as long as it lasts. Otherwise deleting an account would undo a ban.',
          'Kill records, which delete themselves after 30 days, and the game server log, also after 30 days, and the staff log of the app, after 90 days.',
          'What the law requires us to keep.',
        ),
      },
      {
        id: 'disconnect',
        title: 'Disconnect Discord and Roblox yourself',
        body: `<p>This stops the connection right away. It does not delete what we already have, so ask us as well.</p>${list(
          '<strong>Discord:</strong> User Settings, then Authorized Apps. Find RockHard Bot (it may be listed as HARDPVP) and choose Deauthorize.',
          '<strong>Roblox:</strong> in your account settings, open the list of connected apps and remove HARDPVP.',
          '<strong>Your computer:</strong> sign out in the app’s settings and uninstall HARDPVP in Windows.',
        )}`,
      },
    ],
    contact,
  );
