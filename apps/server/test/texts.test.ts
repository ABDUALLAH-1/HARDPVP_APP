import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSync } from 'vite';
import { ar } from '../src/texts/ar.ts';
import { arabic, inArabic } from '../src/texts/arabic.ts';

type Node = { type: string; start: number; [key: string]: unknown };

const SRC = join(import.meta.dirname, '../src');
/** The website has its own texts, and the simulator pretends to be ER:LC. */
const SKIP = new Set(['website', 'sim', 'texts']);
const files = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? (SKIP.has(entry.name) ? [] : files(join(folder, entry.name))) : [join(folder, entry.name)],
  );

function walk(value: unknown, visit: (node: Node) => void): void {
  if (Array.isArray(value)) value.forEach((entry) => walk(entry, visit));
  else if (value && typeof value === 'object') {
    if (typeof (value as Node).type === 'string') visit(value as Node);
    Object.values(value).forEach((entry) => walk(entry, visit));
  }
}

/** Every text an expression can become, with a name or number where it has one. */
function written(node: Node | undefined): string[] {
  if (!node) return [];
  if (node.type === 'Literal') return typeof node.value === 'string' && node.value ? [node.value] : [];
  if (node.type === 'ConditionalExpression') return [...written(node.consequent as Node), ...written(node.alternate as Node)];
  if (node.type === 'ArrowFunctionExpression') return written(node.body as Node);
  if (node.type === 'CallExpression') return written((node.callee as Node).object as Node | undefined);
  if (node.type !== 'TemplateLiteral') return [];
  const quasis = (node.quasis as { value: { cooked: string } }[]).map((q) => q.value.cooked);
  return (node.expressions as Node[]).reduce<string[]>(
    (texts, expression, i) => {
      // Only a word that changes with a number is part of the sentence. Anything else is a value.
      const parts = expression.type === 'ConditionalExpression' ? choices(expression) : ['17'];
      return texts.flatMap((text) => parts.map((part) => text + part + quasis[i + 1]));
    },
    [quasis[0]!],
  );
}
const choices = (node: Node): string[] =>
  [node.consequent as Node, node.alternate as Node].map((n) => (n.type === 'Literal' ? String(n.value) : '17'));

/** Where the backend says something to a person: the function and which of its values. */
const SAYS = new Map(Object.entries({
  UserError: [1], alert: [0], onAlert: [0], onWaiting: [0], suspect: [2], notify: [1, 2],
  '#send': [1], send: [2], '#teleport': [1], '#add': [1], '#tellStaff': [1], '#finish': [2], '#requeue': [1], '#ban': [2], ban: [2], '#caught': [2],
}));
const FIELDS = new Set(['title', 'body', 'label', 'message', 'reason']);
const SENTENCES = new Set(['whyDropped', 'title', 'label', 'text']);

const said = new Map<string, string>();
for (const file of files(SRC)) {
  const source = readFileSync(file, 'utf8');
  const add = (node: Node | undefined) => written(node).forEach((text) => said.set(text, `${file.slice(SRC.length + 1)}:${source.slice(0, node!.start).split('\n').length}`));
  walk(parseSync(file, source).program, (node) => {
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const callee = node.callee as Node;
      const property = callee.property as Node | undefined;
      const name = callee.type === 'MemberExpression' ? `${property!.type === 'PrivateIdentifier' ? '#' : ''}${property!.name as string}` : (callee.name as string);
      const args = node.arguments as Node[];
      SAYS.get(name)?.forEach((at) => add(args[at]));
      if (name === 'push' && (callee.object as Node).name === 'notes') add(args[0]);
    }
    if (node.type === 'Property' && FIELDS.has((node.key as Node).name as string)) add(node.value as Node);
    if (node.type === 'VariableDeclarator' && SENTENCES.has((node.id as Node).name as string)) add(node.init as Node);
    // The answers to what players type in the game.
    if (node.type === 'ReturnStatement' && file.endsWith('backend.ts')) add(node.argument as Node);
  });
}

describe('what the backend says in Arabic', () => {
  it('covers every error, notice and alert', () => {
    expect(said.size).toBeGreaterThan(150);
    const missing = [...said].filter(([text]) => /[A-Z][a-z]+|[a-z]{2} [a-z]{2}/.test(text) && arabic(text) === null);
    if (process.env.LIST) console.log(missing.map(([text]) => text).join("\n"));
    expect(missing.map(([text, where]) => `${where} ${text}`)).toEqual([]);
  });

  it('has no text that nobody says', () => {
    const texts = [...said.keys()];
    const inside = new Set(['Someone', 'Not placed yet']);
    const unused = Object.keys(ar).filter((key) => !inside.has(key) && !texts.some((text) => arabic(text, key) !== null));
    expect(unused).toEqual([]);
  });

  it('keeps every value', () => {
    const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    expect(Object.entries(ar).filter(([english, text]) => holes(english) !== holes(text))).toEqual([]);
  });

  it('puts names apart, joins lists and leaves what people wrote', () => {
    const iso = (text: string) => `\u2068${text}\u2069`;
    expect(arabic('Sara_Q reported Tariq and Noor')).toBe(ar['{name} reported {names}']!.replace('{name}', iso('Sara_Q')).replace('{names}', `${iso('Tariq')} و${iso('Noor')}`));
    expect(arabic('Tariq: 5 kills in 3 seconds.')).toBe(`${iso('Tariq')}: ${arabic('5 kills in 3 seconds.')}`);
    expect(arabic('Kept insulting my team in the hub')).toBeNull();
  });

  it('translates only what the backend wrote in an answer', () => {
    const view = { alerts: [{ id: 'a', text: 'You are banned.', name: 'You are banned.' }], reason: 'camping', n: 3, none: null };
    expect(inArabic(view)).toEqual({ ...view, alerts: [{ id: 'a', text: ar['You are banned.'], name: 'You are banned.' }] });
  });
});
