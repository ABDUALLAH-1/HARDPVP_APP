import { COMMAND_DURATION_BOUNDS, PLUGINS_REGISTRY, parseDuration, type DurationBounds } from '@rockhard/shared';
import { tr, trDuration, trListed, type HasLanguage } from '../../i18n/index.js';

type SlashOptionType = 'user' | 'string' | 'boolean';

export interface SlashOption {
  name: string;
  description: string;
  type: SlashOptionType;
  required?: boolean;
  /** At most 25; Discord refuses all commands when one has more. Use `suggestions` for lists that grow. */
  choices?: ReadonlyArray<{ name: string; value: string }>;
  /** Offered while typing, by their English or translated name. Any other text still works. */
  suggestions?: ReadonlyArray<{ name: string; value: string }>;
  /** The longest text Discord accepts. */
  max?: number;
  /** Offers common durations inside these bounds while typing. Any other valid duration still works. */
  duration?: DurationBounds;
}

/** What the member filled in: ids for users, plain values for the rest. */
export type SlashValues = Record<string, string | number | boolean | undefined>;

export interface SlashArgs {
  /** Same argument list a prefix command would produce. An entry may contain spaces. */
  args: string[];
  /** The duration option, kept apart so an answer such as "2 hours" is never read as a duration. */
  duration?: string;
}

export interface SlashCommandSpec {
  options: readonly SlashOption[];
  toArgs: (values: SlashValues) => SlashArgs;
}

const text = (name: string, description: string, required = false, max?: number): SlashOption => ({
  name,
  description,
  type: 'string',
  required,
  max,
});

/** Builds the argument list from one option, which may be left empty. */
const only =
  (name: string) =>
  (values: SlashValues): SlashArgs => ({ args: values[name] === undefined ? [] : [String(values[name])] });

/**
 * Typed options per slash command. Only what the command handlers really support is listed;
 * commands that take no input are left out.
 */
export const SLASH_COMMANDS: Readonly<Record<string, SlashCommandSpec>> = {
  docs: { options: [text('query', 'What to look for')], toArgs: only('query') },
  session: {
    options: [
      {
        name: 'action',
        description: 'What to do',
        type: 'string',
        required: true,
        choices: [
          { name: 'Open a vote', value: 'vote' },
          { name: 'Start now', value: 'start' },
          { name: 'End', value: 'end' },
        ],
      },
    ],
    toArgs: only('action'),
  },
  broadcast: {
    options: [
      {
        name: 'action',
        description: 'Leave empty to write a broadcast',
        type: 'string',
        choices: [{ name: 'Post the sign-up message here', value: 'signup' }],
      },
    ],
    toArgs: only('action'),
  },
  help: { options: [text('command', 'A command, a category, or "custom"')], toArgs: only('command') },
  plugins: {
    options: [
      {
        name: 'filter',
        description: 'Only show these plugins',
        type: 'string',
        choices: ['enabled', 'disabled'].map((value) => ({ name: value, value })),
      },
    ],
    toArgs: only('filter'),
  },
  dashboard: {
    options: [
      {
        name: 'plugin',
        description: 'Open this plugin directly',
        type: 'string',
        suggestions: PLUGINS_REGISTRY.map((p) => ({ name: p.defaultName, value: p.slug })),
      },
    ],
    toArgs: only('plugin'),
  },
  poll: {
    options: [
      text('question', 'What to ask', true, 300),
      ...Array.from({ length: 10 }, (_, i) =>
        text(`answer${i + 1}`, 'An answer. It can start with an emoji', i < 2, 60)
      ),
      {
        name: 'duration',
        description: 'How long it runs, up to 32 days (default 1 day)',
        type: 'string',
        duration: COMMAND_DURATION_BOUNDS.poll,
      },
      { name: 'several', description: 'Let people pick several answers', type: 'boolean' },
    ],
    toArgs: (v) => ({
      duration: v.duration === undefined ? undefined : String(v.duration),
      args: [
        // A "|" inside an answer would look like the start of the next one.
        [v.question, ...Array.from({ length: 10 }, (_, i) => v[`answer${i + 1}`])]
          .filter((part) => part !== undefined)
          .map((part) => String(part).replaceAll('|', '/'))
          .join(' | '),
      ],
    }),
  },
  profile: {
    options: [{ name: 'user', description: 'Player (default: you)', type: 'user' }],
    toArgs: only('user'),
  },
};

export const slashOptionsFor = (commandName: string): readonly SlashOption[] =>
  SLASH_COMMANDS[commandName]?.options ?? [];

/** Turns filled-in options into the argument list the command handlers understand, or an error message. */
export function buildSlashArgs(commandName: string, values: SlashValues, config: HasLanguage): SlashArgs | string {
  const result = SLASH_COMMANDS[commandName]?.toArgs(values) ?? { args: [] };
  if (result.duration === undefined) return result;

  const bounds = slashOptionsFor(commandName).find((o) => o.duration)?.duration;
  const parsed = parseDuration(result.duration, bounds);
  if (!parsed || parsed.remainder) {
    return tr(config, '`{duration}` is not a duration. Try `10m`, `2h` or `7d`.', { duration: result.duration });
  }
  if (parsed.error && bounds) {
    return tr(config, 'Duration must be between {time} and {time2}.', {
      time: trDuration(config, bounds.minMs),
      time2: trDuration(config, bounds.maxMs),
    });
  }
  return result;
}

const COMMON_DURATIONS = ['1h', '2h', '6h', '12h', '1d', '3d', '7d', '14d', '30d'];

const MAX_SUGGESTIONS = 25;

export function suggestFrom(
  typed: string,
  list: NonNullable<SlashOption['suggestions']>,
  config: HasLanguage = {}
): Array<{ name: string; value: string }> {
  const query = typed.trim().toLowerCase();
  return list
    .map(({ name, value }) => ({ name: trListed(config, name).slice(0, 100), english: name, value }))
    .filter((item) => [item.name, item.english, item.value].some((text) => text.toLowerCase().includes(query)))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name, value }) => ({ name, value }));
}

/** Autocomplete for a duration option: what was typed (if valid) first, then common values. */
export function suggestDurations(
  typed: string,
  bounds: DurationBounds,
  config: HasLanguage = {}
): Array<{ name: string; value: string }> {
  const query = typed.trim().toLowerCase();
  const fits = (value: string) => {
    const parsed = parseDuration(value, bounds);
    return parsed && !parsed.error && !parsed.remainder ? parsed.durationMs : null;
  };
  const candidates = [
    ...(query && fits(query) !== null ? [query] : []),
    ...COMMON_DURATIONS.filter((d) => d.startsWith(query)),
  ];
  return [...new Set(candidates)]
    .flatMap((value) => {
      const ms = fits(value);
      return ms === null || value.length > 100
        ? []
        : [{ name: `${value} (${trDuration(config, ms)})`.slice(0, 100), value }];
    })
    .slice(0, MAX_SUGGESTIONS);
}
