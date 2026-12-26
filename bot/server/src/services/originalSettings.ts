import { defaultSections, type GuildConfigDoc } from '../db/models/GuildConfig.js';
import { translateDefaultTexts } from '../i18n/defaultTexts.js';
import { languageOf } from '../i18n/index.js';

/** The settings as RockHard Bot arrived with them, in the language of the server. */
export function originalSettings(cfg: GuildConfigDoc): GuildConfigDoc {
  const arabic = structuredClone(defaultSections()) as unknown as GuildConfigDoc;
  const fresh = { ...arabic, ...translateDefaultTexts(arabic, languageOf(cfg)) };
  fresh.core.language = languageOf(cfg);
  return fresh;
}
