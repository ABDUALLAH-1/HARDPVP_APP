# HARDPVP

A Windows app, its backend and website, and the Discord bot RockHard Bot with its dashboard. All of it runs on one Awtad server, one MongoDB cluster and one Discord application.

- Before changing anything that crosses two parts, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): who owns which data, which part answers which address, and where each kind of change belongs.
- Use the words of [CONTEXT.md](CONTEXT.md) in code, texts and docs. What was decided about playing, and what ER:LC forces, is in [docs/RULES.md](docs/RULES.md), and for the bot in [docs/BOT.md](docs/BOT.md).
- A choice that looks odd usually has its reason in `docs/adr` or `bot/docs/adr`. Record a new choice there when it is hard to undo.
- The code is the source of truth. Write down only what it cannot say: a reason, a rejected way, a meaning, or where to look. When a doc and the code disagree, the doc is wrong.

## Two installs

The root and `bot/` each have their own lock file. The bot cannot install the root's packages. It reads `packages/brand` by path, and the dashboard also `packages/ui` and `packages/shared`, with the bot's own React, HeroUI, Lucide and zod. Its Prettier and ESLint cover only `bot/`. Run commands for the bot from `bot/`.

| | Root | `bot/` |
|---|---|---|
| Types | `npm run typecheck` | `npm run typecheck` |
| Tests | `npm test` | `npm test` (split with `npx vitest run --shard=1/3`) |
| Style | | `npm run lint`, `npm run format:check` |

Root tests that need a database are skipped without `TEST_MONGODB_URI` or `MONGOD` (the path of a `mongod`). Set one before calling a backend change tested.

## What the code does not tell you

- **HeroUI in the app**: a component used for the first time needs its line in `apps/desktop/src/ui/heroui.css`, or it has no styles.
- **Texts of the dashboard**: the English text is the key, and `bot/web/src/i18n/ar-ui.ts` needs the Arabic. Tests fail on missing and unused texts, including server errors. They read an error only when it is written as `return '...'` or `badRequest('...')`.
- **Texts of the app, the staff panel and the backend**: `t('...')` with the English text as the key, and the Arabic in `apps/desktop/src/ar.ts`, `packages/ui/src/ar.ts` or `apps/server/src/texts/ar.ts`. Tests fail on missing and unused texts.
- **Bot messages** are formal Arabic, with game words kept in English.
- **`bot/shared`**: tests and the dashboard read its source, but the bot's own server and its types read the build. `npm run typecheck` builds it first.
- **The list of Players** the backend gives the bot is fixed by `apps/server/test/roster.json`. Change both sides together with it.
- **Everything for ER:LC goes through the backend's one command queue** (ADR 0001).

## Releasing

A merge to the default branch publishes only when it raises `version` in `apps/desktop/src-tauri/tauri.conf.json` (with `Cargo.toml` and `Cargo.lock`): the app, the backend, and the bot if `bot/`, `packages/brand/`, `packages/ui/` or `packages/shared/` changed. The release tag is one whole number ahead of the version (0.1.0 is `v1.1.0`, ADR 0026). Without a new version nothing goes out, the bot included. `deploy/index.js` is uploaded to the host by hand.
