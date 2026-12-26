import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { languageOf } from '../i18n/index.js';

/** The settings as RockHard Bot arrived with them, in the language of the server. */
export function originalSettings(cfg: GuildConfigDoc): GuildConfigDoc {
  const fresh = structuredClone(defaultSections()) as unknown as GuildConfigDoc;
  fresh.core.language = languageOf(cfg);
  return fresh;
}
