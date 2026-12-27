import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import type { Texts } from '../src/texts.ts';

type Node = { type: string; start: number; [key: string]: unknown };

const files = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && entry.name !== 'ar.ts' ? [path] : [];
  });

function walk(value: unknown, visit: (node: Node) => void): void {
  if (Array.isArray(value)) value.forEach((entry) => walk(entry, visit));
  else if (value && typeof value === 'object') {
    if (typeof (value as Node).type === 'string') visit(value as Node);
    Object.values(value).forEach((entry) => walk(entry, visit));
  }
}

/** The texts an expression can be, when it is written out: `'one'` or `yes ? 'one' : 'two'`. */
function written(node: Node | undefined): string[] {
  if (!node) return [];
  if (node.type === 'Literal') return typeof node.value === 'string' ? [node.value] : [];
  if (node.type === 'JSXExpressionContainer') return written(node.expression as Node);
  if (node.type === 'ConditionalExpression') return [...written(node.consequent as Node), ...written(node.alternate as Node)];
  return [];
}

/** What people read: the props that end up on the screen. */
const SPOKEN = new Set(['title', 'label', 'hint', 'placeholder', 'aria-label', 'alt', 'confirm', 'action']);

export interface Scan {
  /** Texts in `t`, `mark` and `Rich`. */
  single: Set<string>;
  /** Texts in `count`, by their form for many. */
  counted: Set<string>;
  /** English on the screen that skips the catalogue. */
  bare: string[];
}

/** Finds the texts in the source of one or more folders. */
export function scan(folders: string[]): Scan {
  const found: Scan = { single: new Set(), counted: new Set(), bare: [] };
  for (const file of folders.flatMap(files)) {
    const source = readFileSync(file, 'utf8');
    const bare = (node: Node, text: string) => {
      // Two letters in a row make a word. Names, links and commands are the same in every language.
      const words = text.replace(/https:.*|^:h .*|HARDPVP|HARDINET|ER:LC|Roblox|Discord|F11?\b|[123]v[123]/g, '').trim();
      if (/[A-Za-z]{2}/.test(words)) found.bare.push(`${file}:${source.slice(0, node.start).split('\n').length} ${text.trim()}`);
    };
    walk(parseSync(file, source).program, (node) => {
      if (node.type === 'CallExpression') {
        const name = (node.callee as Node).name;
        const args = node.arguments as Node[];
        if (name === 't' || name === 'mark') written(args[0]).forEach((text) => found.single.add(text));
        if (name === 'count') written(args[2]).forEach((text) => found.counted.add(text));
      }
      if (node.type === 'JSXText') bare(node, String(node.value));
      if (node.type === 'JSXOpeningElement') {
        const rich = (node.name as Node).name === 'Rich';
        for (const attribute of node.attributes as Node[]) {
          const name = (attribute.name as Node | undefined)?.name as string;
          const texts = written(attribute.value as Node);
          if (rich && name === 'text') texts.forEach((text) => found.single.add(text));
          else if (SPOKEN.has(name)) texts.forEach((text) => bare(attribute, text));
        }
      }
    });
  }
  return found;
}

const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

/** Everything that is wrong with a catalogue: nothing when it fits the source. `known` holds the texts another catalogue has. */
export function problems({ single, counted, bare }: Scan, arabic: Texts, known: Texts = {}): string[] {
  const wrong = bare.map((text) => `not translatable: ${text}`);
  for (const text of [...single, ...counted]) {
    const own = arabic[text] ?? known[text];
    if (own === undefined) wrong.push(`no Arabic: ${text}`);
    else if ((typeof own !== 'string') !== counted.has(text)) wrong.push(`one text or four forms: ${text}`);
  }
  for (const [text, own] of Object.entries(arabic)) {
    if (!single.has(text) && !counted.has(text)) wrong.push(`not used: ${text}`);
    if (known[text] !== undefined) wrong.push(`in both catalogues: ${text}`);
    if (typeof own === 'string' && holes(own).join() !== holes(text).join()) wrong.push(`other placeholders: ${text}`);
    if (typeof own !== 'string' && holes(own[3]).join() !== holes(text).join()) wrong.push(`other placeholders: ${text}`);
  }
  return wrong;
}
