import { PermissionFlagsBits, type Client, type Guild } from 'discord.js';
import { buildBotEmbed } from '../bot/commands/helpers.js';
import type { GuildConfigDoc } from '../db/models/GuildConfig.js';
import { GivenRoleModel } from '../db/models/Desk.js';
import { tr, type BotText } from '../i18n/index.js';
import { allMembers } from './allMembers.js';
import { askDesk, type DeskAnswer } from './game.js';
import { getGuildConfig } from './guildConfigCache.js';
import { roleBlockReason } from './roleSafety.js';

/** Discord allows about one change a second, so many changes are spread over a few rounds. */
const CHANGES_PER_ROUND = 15;
const COLORS = { quiet: '#71717a', good: '#17c964', watch: '#f5a524', bad: '#f31260' } as const;

type Data = Record<string, string>;
type Sentence = [title: BotText, color: keyof typeof COLORS, say: BotText | ((data: Data) => BotText) | null];

/** The words for every sentence the backend asks for: `DESK_TEXTS` in `packages/shared/src/server-care.ts`. A test compares them. */
export const SENTENCES: Record<string, Sentence> = {
  call: [
    'Mod call',
    'watch',
    ({ by }) => (by ? '**{who}** called for staff. **{by}** answered.' : '**{who}** called for staff.'),
  ],
  kill: ['Kills', 'quiet', '**{who}** killed **{victim}**'],
  command: ['Commands', 'quiet', '**{who}**: `{command}`'],
  join: ['Joins and leaves', 'quiet', '**{who}** joined the game server'],
  left: ['Joins and leaves', 'quiet', '**{who}** left the game server'],
  zoneKill: ['Safe Zone', 'watch', '**{who}** killed **{victim}** in **{zone}**.'],
  zoneAction: ['Safe Zone', 'bad', '**{who}** killed **{victim}** in **{zone}**.'],
  warn: ['Punishment', 'watch', '**{by}** warned **{who}** ({points} points).'],
  kick: ['Punishment', 'watch', '**{by}** kicked **{who}**.'],
  ban: ['Punishment', 'bad', '**{by}** banned **{who}**.'],
  unban: ['Punishment', 'good', '**{by}** lifted the ban of **{who}**.'],
  teamBan: ['Punishment', 'watch', '**{by}** gave **{who}** a Team Ban from **{team}**.'],
  bolo: ['Punishment', 'bad', '**{by}** started a Bolo for **{who}**.'],
  boloFound: ['Punishment', 'bad', 'The Bolo found **{who}**, who is banned now.'],
  undone: ['Punishment', 'good', '**{by}** took back the {kind} of **{who}**.'],
  rollback: ['Raid Rollback', 'bad', '**{by}** took back {count} commands of **{who}**.'],
  report: ['Reports and appeals', 'watch', null],
  shiftStart: ['Shifts', 'quiet', '**{who}** started a Shift.'],
  shiftBreak: ['Shifts', 'quiet', '**{who}** takes a break.'],
  shiftBack: ['Shifts', 'quiet', '**{who}** is back from the break.'],
  shiftEnd: ['Shifts', 'quiet', '**{who}** ended the Shift after {minutes} minutes.'],
  afk: ['Staff who are AFK', 'watch', '**{who}** has not moved for {minutes} minutes while on Shift.'],
  afkStill: ['Staff who are AFK', 'bad', '**{who}** has still not moved, for {minutes} minutes now.'],
  afkBack: ['Staff who are AFK', 'good', '**{who}** is moving again.'],
  leaveAsk: ['Leaves of staff', 'watch', '**{who}** asks for a Leave from {from} to {until}.'],
  leaveApproved: ['Leaves of staff', 'good', '**{by}** approved the Leave of **{who}**.'],
  leaveDenied: ['Leaves of staff', 'bad', '**{by}** refused the Leave of **{who}**.'],
  leaveEnded: ['Leaves of staff', 'quiet', 'The Leave of **{who}** is over.'],
  infraction: ['Infraction', 'bad', '**{who}** got an Infraction from **{by}**: {kind}'],
  infractionVoid: ['Infraction', 'good', '**{by}** took back an Infraction of **{who}**: {kind}'],
  promotion: ['Staff Promotion', 'good', '**{who}** was promoted to **{to}** by **{by}**.'],
  recommend: ['Staff Promotion', 'quiet', '**{by}** recommends a promotion for **{who}**.'],
  feedback: ['Staff Feedback', 'quiet', '**{by}** rated **{who}**: {stars} of 5'],
  matchStart: ['Matches', 'quiet', '**{map}** ({mode}) started: **{first}** against **{second}**.'],
  matchEnd: ['Matches', 'good', '**{map}** ({mode}): **{winners}** beat **{losers}**, {score}.'],
  matchDraw: ['Matches', 'quiet', '**{map}** ({mode}) ended without a winner.'],
  search: ['Searching', 'quiet', '**{who}** is searching for a {modes} Match.'],
  newPlayer: ['Accounts', 'good', '**{who}** signed in to the app for the first time.'],
  signedIn: ['Accounts', 'quiet', '**{who}** signed in to the app.'],
  linked: ['Accounts', 'good', '**{who}** linked the Roblox account **{roblox}**.'],
  clanNew: ['Gangs', 'good', '**{who}** started the Gang **{clan}**.'],
  clanJoin: ['Gangs', 'good', '**{who}** joined **{clan}**.'],
  clanLeave: ['Gangs', 'quiet', '**{who}** left **{clan}**.'],
  clanKick: ['Gangs', 'watch', '**{who}** was removed from **{clan}**.'],
  clanGone: ['Gangs', 'bad', 'The Gang **{clan}** was deleted.'],
  clanWar: ['Gangs', 'good', '**{winners}** won the Gang war against **{losers}**, {score}.'],
  eventJoin: ['Events', 'quiet', '**{who}** signed up for **{event}**.'],
  bought: ['Store', 'good', '**{who}** bought **{what}** for {price} Hard Stars.'],
  stars: ['Store', 'watch', '**{who}**: {amount} Hard Stars, by **{by}**.'],
  staffDid: ['Staff actions', 'quiet', '**{by}** used `{command}`: {detail}'],
};
const WORDS: Record<string, BotText> = {
  notice: 'Notice',
  inactivity: 'Inactivity',
  warning: 'Warning',
  warn: 'Warning',
  strike: 'Strike',
  demotion: 'Demotion',
  termination: 'Termination',
  kick: 'Kick',
  ban: 'Ban',
  teamBan: 'Team Ban',
  bolo: 'Bolo',
};
/** Sentences that say how long something lasts, where no date means for good. */
const LASTING = ['ban', 'teamBan', 'bolo'];

/** Names and reasons come from people, so they must not turn into formatting, links or mentions. */
const plain = (text: string) => text.replace(/[\\*_~`|>#[\]()<@]/g, '\\$&');
const stamp = (at: string) => `<t:${Math.floor(Number(at) / 1000)}:D>`;

export function describePost(
  cfg: GuildConfigDoc,
  text: string,
  data: Data
): { title: string; color: string; body: string } | null {
  const sentence = SENTENCES[text];
  if (!sentence) return null;
  const [title, color, say] = sentence;
  const word = (value = '') => (WORDS[value] ? tr(cfg, WORDS[value]) : plain(value));
  const vars: Data = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === 'from' || key === 'until') vars[key] = /^\d+$/.test(value) ? stamp(value) : plain(value);
    else if (key === 'kind' || key === 'action') vars[key] = word(value);
    // It stands between back quotes, where a backslash would show.
    else if (key === 'command') vars[key] = value.replaceAll('`', "'");
    else vars[key] = plain(value);
  }
  // Without words of its own it arrives as a whole sentence.
  const first = !say ? (vars.text ?? '') : tr(cfg, typeof say === 'function' ? say(data) : say, vars);
  const lines = [first];
  if (text === 'feedback' && vars.text) lines.push(vars.text);
  if (vars.reason) lines.push(tr(cfg, 'Reason: {reason}', { reason: vars.reason }));
  if (vars.left) lines.push(tr(cfg, 'Warnings left: {left}', { left: vars.left }));
  if (vars.action) lines.push(tr(cfg, 'What followed: {action}', { action: vars.action }));
  if (LASTING.includes(text))
    lines.push(vars.until ? tr(cfg, 'Until {until}', { until: vars.until }) : tr(cfg, 'For good'));
  if (data.evidence) lines.push(...data.evidence.split('\n').filter((link) => /^https:\/\/\S+$/.test(link)));
  return { title: tr(cfg, title), color: COLORS[color], body: lines.join('\n') };
}

const guildOfRole = (client: Client<true>, id: string): Guild | undefined =>
  client.guilds.cache.find((guild) => guild.roles.cache.has(id));

/** Lines of the same sort in the same channel become one message, or a busy server would fill the channel. */
async function write(client: Client<true>, posts: DeskAnswer['posts']): Promise<void> {
  const messages: Array<{ channel: string; title: string; color: string; body: string }> = [];
  for (const { channel, text, data } of posts) {
    const found = client.channels.cache.get(channel);
    if (!found || found.isDMBased() || !found.isSendable()) continue;
    const said = describePost(await getGuildConfig(found.guild.id), text, data);
    if (!said) continue;
    const open = messages.findLast((m) => m.channel === channel);
    if (open && open.title === said.title && open.color === said.color && open.body.length + said.body.length < 3500)
      open.body += `\n${said.body.includes('\n') ? '\n' : ''}${said.body}`;
    else messages.push({ channel, ...said });
  }
  for (const { channel, title, color, body } of messages) {
    const found = client.channels.cache.get(channel);
    if (!found?.isSendable()) continue;
    await found
      .send({ embeds: [buildBotEmbed(title, body.slice(0, 4000), color)], allowedMentions: { parse: [] } })
      .catch((err: unknown) =>
        console.warn(`[RockHard Bot] Could not write in ${channel}:`, err instanceof Error ? err.message : err)
      );
  }
}

/** A Staff Rank was changed on the staff pages. Roles that are not safe to give are left alone. */
async function moveRank(client: Client<true>, { discordId, give, take }: DeskAnswer['moves'][number]): Promise<void> {
  const guild = [give, ...take].map((id) => id && guildOfRole(client, id)).find(Boolean);
  const member = guild && (await guild.members.fetch(discordId).catch(() => null));
  if (!member) return;
  const reason = tr(await getGuildConfig(member.guild.id), 'HARDPVP app');
  const safe = (id: string) => {
    const role = member.guild.roles.cache.get(id);
    const why = role ? roleBlockReason(member.guild, role) : null;
    if (why)
      console.warn(`[RockHard Bot] The Staff Rank ${id} was not changed: ${why.text.replace('{name}', role!.name)}`);
    return Boolean(role && !why);
  };
  try {
    // The new one first: somebody whose old rank cannot be taken still has what they were promised.
    if (give && !member.roles.cache.has(give) && safe(give)) await member.roles.add(give, reason);
    const gone = take.filter((id) => member.roles.cache.has(id) && safe(id));
    if (gone.length > 0) await member.roles.remove(gone, reason);
  } catch (err) {
    console.warn(
      `[RockHard Bot] Could not change the Staff Rank of ${discordId}:`,
      err instanceof Error ? err.message : err
    );
  }
}

/** Roles for as long as something lasts, like being in the game server. Only roles that the bot gave are taken back. */
async function giveRoles(guild: Guild, roles: Record<string, string[]>): Promise<void> {
  const given = await GivenRoleModel.find({ guildId: guild.id }).lean<Array<{ userId: string; roleId: string }>>();
  const here = Object.keys(roles).filter((id) => guild.roles.cache.has(id));
  if (given.length === 0 && here.length === 0) return;
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) return;
  await allMembers(guild);
  const reason = tr(await getGuildConfig(guild.id), 'HARDPVP app');
  let left = CHANGES_PER_ROUND;
  const one = async (change: () => Promise<unknown>, userId: string) => {
    left--;
    await change().catch((err: unknown) =>
      console.warn(`[RockHard Bot] Could not change a role of ${userId}:`, err instanceof Error ? err.message : err)
    );
  };
  for (const { userId, roleId } of given) {
    if (left <= 0) return;
    if (roles[roleId]?.includes(userId)) continue;
    const member = guild.members.cache.get(userId);
    const record = { guildId: guild.id, userId, roleId };
    if (!member?.roles.cache.has(roleId)) await GivenRoleModel.deleteOne(record);
    else
      await one(async () => {
        await member.roles.remove(roleId, reason);
        await GivenRoleModel.deleteOne(record);
      }, userId);
  }
  for (const roleId of here) {
    if (roleBlockReason(guild, guild.roles.cache.get(roleId)!)) continue;
    for (const userId of roles[roleId]!) {
      if (left <= 0) return;
      const member = guild.members.cache.get(userId);
      if (!member || member.roles.cache.has(roleId)) continue;
      await one(async () => {
        const record = { guildId: guild.id, userId, roleId };
        // Written down before it is given, so no role is ever left behind.
        await GivenRoleModel.updateOne(record, { $set: record }, { upsert: true });
        await member.roles.add(roleId, reason);
      }, userId);
    }
  }
}

/** The number of the last thing that was carried out. The backend forgets everything up to it. */
let got = 0;
let running = false;

/** Asks the backend what to write in Discord and who gets which role, and does it. Runs with every round of the scheduler. */
export async function carryOut(client: Client): Promise<void> {
  if (running || !client.isReady()) return;
  running = true;
  try {
    const channels = [...client.channels.cache.values()]
      .flatMap((c) => (!c.isDMBased() && !c.isThread() && c.isSendable() ? [{ id: c.id, name: c.name }] : []))
      .slice(0, 1_000);
    const answer = await askDesk({ channels, got });
    if (!answer) return;
    // Counted before it is done: writing the same thing twice is worse than losing a line when Discord fails.
    got = Math.max(got, ...answer.posts.map((p) => p.id), ...answer.moves.map((m) => m.id));
    for (const move of answer.moves) await moveRank(client, move);
    await write(client, answer.posts);
    if (answer.roles) for (const guild of client.guilds.cache.values()) await giveRoles(guild, answer.roles);
  } finally {
    running = false;
  }
}
