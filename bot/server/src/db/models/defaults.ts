import type {
  AutomodConfig,
  AutomodFilterKey,
  AutoPunishConfig,
  BanAppealConfig,
  LoggingConfig,
  LoggingEventKey,
  ReportConfig,
  SuggestionsConfig,
  TicketsConfig,
  VoiceConfig,
  WelcomeConfig,
} from '@rockhard/shared';

/**
 * How RockHard Bot arrives (docs/BOT.md). The texts are in English here and are stored in Arabic
 * (i18n/defaultTexts.ts). Channels and roles are filled in by Setup (setup/wire.ts).
 */
export const BRAND_COLOR = '#5DE0E6';
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const FILTER_KEYS: AutomodFilterKey[] = [
  'antiSpam',
  'multiUserSpam',
  'scamPatterns',
  'badWords',
  'imageSpam',
  'stickers',
  'inviteLinks',
  'excessiveCaps',
  'duplicatedText',
  'emojiSpam',
  'antiMention',
  'links',
  'files',
  'newlines',
  'massMentions',
  'noHeaders',
  'maxLength',
  'ghostMentions',
];

export function defaultFilters(): AutomodConfig['filters'] {
  const filters = Object.fromEntries(
    FILTER_KEYS.map((key) => [
      key,
      { action: 'disabled', ignoredChannels: [], ignoredCategories: [], ignoredRoles: [] },
    ])
  ) as unknown as AutomodConfig['filters'];
  Object.assign(filters.antiSpam, { action: 'delete_warn', maxCount: 5, windowSec: 5 });
  Object.assign(filters.multiUserSpam, { action: 'delete', maxUsers: 3, maxCount: 4, windowSec: 10 });
  Object.assign(filters.scamPatterns, { action: 'delete_warn' });
  Object.assign(filters.inviteLinks, { action: 'delete_warn' });
  Object.assign(filters.massMentions, { action: 'delete_warn', maxCount: 5 });
  Object.assign(filters.files, {
    action: 'delete_warn',
    blockedExtensions: ['exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'pif', 'vbs', 'ps1', 'lnk', 'jar'],
  });
  Object.assign(filters.badWords, { words: [], antiBypass: true });
  Object.assign(filters.imageSpam, { maxCount: 3 });
  Object.assign(filters.excessiveCaps, { minLength: 8, percent: 70 });
  Object.assign(filters.duplicatedText, { maxCount: 6 });
  Object.assign(filters.emojiSpam, { maxCount: 6 });
  Object.assign(filters.antiMention, { vipUsers: [], vipRoles: [] });
  Object.assign(filters.links, { mode: 'all', domains: [] });
  Object.assign(filters.newlines, { maxCount: 8 });
  Object.assign(filters.maxLength, { maxChars: 1500 });
  Object.assign(filters.ghostMentions, { windowSec: 60 });
  return filters;
}

/** An hour at 3 points and a day at 5. It never bans: that is for staff to decide. */
export const defaultAutoPunish = (): AutoPunishConfig => ({
  mode: 'points',
  pointValues: { warn: 1, mute: 2, kick: 3, softban: 4, ban: 5 },
  rules: [
    { id: 'three', threshold: 3, timeframeMs: 30 * DAY_MS, action: 'temp_mute', durationMs: HOUR_MS },
    { id: 'five', threshold: 5, timeframeMs: 30 * DAY_MS, action: 'temp_mute', durationMs: DAY_MS },
  ],
});

/** What staff need to look back at. Voice, emojis and every used command would bury the rest. */
const LOGGED: LoggingEventKey[] = [
  'messageDelete',
  'messageEdit',
  'bulkMessageDelete',
  'memberJoin',
  'memberLeave',
  'memberKick',
  'memberBan',
  'memberUnban',
  'memberPrune',
  'memberUpdate',
  'serverUpdate',
  'channelCreate',
  'channelDelete',
  'channelUpdate',
  'roleCreate',
  'roleDelete',
  'roleUpdate',
  'inviteCreate',
  'inviteDelete',
  'discordAutomodActionExecution',
];

export const defaultLogging = (): LoggingConfig => ({
  mode: 'embed',
  separateEvents: false,
  ignoredChannels: [],
  ignoredRoles: [],
  pluralKitGraceMs: 1200,
  events: Object.fromEntries(LOGGED.map((key) => [key, { enabled: true }])),
  privateChannelLogs: [],
});

const REPORT_REASONS = ['Insults or harassment', 'Spam', 'Scam or harmful link', 'Unfit content'];

export const defaultReport = (): ReportConfig => ({
  notifyRoles: [],
  blockedRoles: [],
  exemptRoles: [],
  askReason: true,
  allowCustomMessageReason: true,
  messageReasons: [...REPORT_REASONS],
  allowCustomUserReason: true,
  userReasons: [...REPORT_REASONS],
  allowAnonymous: false,
  allowMultipleUsersOnSameMessage: true,
  requireMultipleReports: false,
  requiredReportCount: 2,
  autoDeleteEnabled: false,
  autoDeleteThreshold: 3,
  notifyReportersOnReview: true,
});

export const defaultBanAppeal = (): BanAppealConfig => ({
  enabled: true,
  vanitySlug: 'hardpvp',
  turnaroundMode: 'manual',
  turnaroundDays: 3,
  alertRoles: [],
  bannedReasonSnippets: [],
  allowTempAppeals: false,
  minTempBanDays: 0,
  allowMultipleAppeals: true,
  appealCooldownDays: 14,
  appearance: {
    title: 'Appeal Your Ban — {server.name}',
    description: 'Estimated turnaround: {appealTurnover} day(s).',
    submitLabel: 'Submit Appeal',
    accentColor: BRAND_COLOR,
  },
  questions: [
    { id: 'why', type: 'long_answer', title: 'Why were you banned?', required: true, maxLength: 1000 },
    { id: 'return', type: 'long_answer', title: 'Why should we let you back?', required: true, maxLength: 1000 },
  ],
});

type Question = TicketsConfig['types'][number]['questions'][number];
const ask = (id: string, label: string, type: Question['type'] = 'short', required = true): Question => ({
  id,
  type,
  label,
  required,
});

export const defaultTickets = (): TicketsConfig => ({
  types: [
    {
      id: 'help',
      name: 'Help',
      emoji: '🎫',
      style: 'blurple',
      staffRoles: [],
      pingStaff: true,
      openingText: 'Thank you for opening a ticket, {user}. Tell us how we can help, and staff will answer soon.',
      questions: [],
    },
    {
      id: 'report-player',
      name: 'Report a player',
      emoji: '🚩',
      style: 'red',
      staffRoles: [],
      pingStaff: true,
      openingText: 'Thank you for the report, {user}. Add your clips or screenshots here, and staff will look at them.',
      questions: [ask('player', 'Roblox name of the player'), ask('what', 'What happened, and when?', 'paragraph')],
    },
    {
      id: 'account',
      name: 'Account problem',
      emoji: '👤',
      style: 'grey',
      staffRoles: [],
      pingStaff: true,
      openingText: 'We will look at your account, {user}. Never send a password here: staff will not ask for one.',
      questions: [ask('roblox', 'Your Roblox name'), ask('problem', 'What is the problem?', 'paragraph')],
    },
    {
      id: 'game-ban',
      name: 'Game Ban appeal',
      emoji: '⚖️',
      style: 'grey',
      staffRoles: [],
      pingStaff: true,
      openingText: 'Your appeal has arrived, {user}. Staff will read it and answer you here.',
      questions: [
        ask('roblox', 'Your Roblox name'),
        ask('why', 'Why were you banned?', 'paragraph'),
        ask('return', 'Why should we let you back?', 'paragraph'),
      ],
    },
  ],
  panels: [
    {
      id: 'main',
      typeIds: ['help', 'report-player', 'account', 'game-ban'],
      message: {
        mode: 'embed',
        allowMentions: false,
        embed: {
          title: 'Need help?',
          description: 'Press the button that fits, and a private channel with the staff of **{server.name}** opens.',
          color: BRAND_COLOR,
        },
      },
    },
  ],
  sendTranscriptToMember: true,
  membersCanClose: true,
  blockedRoles: [],
});

export const defaultSuggestions = (): SuggestionsConfig => ({
  managerRoles: [],
  notifyRoles: [],
  notifyManagers: false,
  submissionStyle: 'modal',
  modalTitle: 'Submit a Suggestion',
  modalFields: [{ id: 'f1', type: 'paragraph', label: 'Suggestion', required: true }],
  newSuggestionMessage: {
    mode: 'embed',
    allowMentions: false,
    embed: {
      title: 'New Suggestion',
      description: '{suggestion}',
      color: BRAND_COLOR,
      footerText: 'Status: {suggestion.status}',
      timestamp: true,
    },
  },
  allowMemberVoting: true,
  upvoteButton: { label: 'Upvote', emoji: '👍', style: 'green' },
  downvoteButton: { label: 'Downvote', emoji: '👎', style: 'red' },
  actions: [
    {
      id: 'accept',
      name: 'Accept',
      newStatus: 'Accepted',
      askReason: false,
      messageMode: 'none',
      removeButtonsAfter: true,
    },
    {
      id: 'decline',
      name: 'Decline',
      newStatus: 'Declined',
      askReason: true,
      messageMode: 'none',
      removeButtonsAfter: true,
    },
  ],
  reviewButtons: [
    { id: 'accept', label: 'Accept', style: 'blurple', actionId: 'accept', allowedRoles: [] },
    { id: 'decline', label: 'Decline', style: 'grey', actionId: 'decline', allowedRoles: [] },
  ],
  exclusions: {
    ignoredChannels: [],
    ignoredRoles: [],
    ignoredUsers: [],
    excludedPhrases: [],
    showMatchedPhrases: true,
    filterAutomodBadWords: true,
  },
});

export const defaultVoice = (): VoiceConfig => ({
  creators: [{ id: 'main', nameTemplate: "{user.nick}'s room", userLimit: 0 }],
  counters: [],
});

export const defaultWelcome = (): WelcomeConfig => ({
  regularAutoroles: [],
  ignoreBotsForRegularAutoroles: true,
  botAutoroles: [],
  waitForMembershipScreening: false,
  messages: [
    {
      id: 'join',
      type: 'join',
      sendInDm: false,
      deleteAfterMinutes: null,
      skipOnRejoin: true,
      message: { mode: 'text', content: 'Welcome to **{server.name}**, {user}!', allowMentions: true },
      card: {
        enabled: true,
        title: 'Welcome, {user.nick}',
        subtitle: 'Member number {server.members}',
        style: { backgroundColor: '#000000', accentColor: BRAND_COLOR, textColor: '#FFFFFF' },
      },
    },
  ],
});
