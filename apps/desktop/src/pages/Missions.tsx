import { rules, type BadgeId, type MissionView, type MissionsPage } from '@hardpvp/shared';
import { count, facts, t, useLoad } from '@hardpvp/ui';
import { CalendarCheck, Crosshair, Crown, Flame, Medal, Mountain, Swords, Trophy, type LucideIcon } from 'lucide-react';
import { api } from '../net/api.ts';
import { StarAmount } from '../ui/stars.tsx';

const MISSION: Record<MissionView['counts'], (goal: number) => string> = {
  matches: (n) => count(n, 'Play {n} match', 'Play {n} matches'),
  rounds: (n) => count(n, 'Win {n} round', 'Win {n} rounds'),
  kills: (n) => count(n, 'Get {n} kill in matches', 'Get {n} kills in matches'),
  wins: (n) => count(n, 'Win {n} match', 'Win {n} matches'),
  rankedWins: (n) => count(n, 'Win {n} ranked match', 'Win {n} ranked matches'),
  teamWins: (n) => count(n, 'Win {n} match with a team', 'Win {n} matches with a team'),
};

export function Missions() {
  const { data } = useLoad('missions', () => api.get<MissionsPage>('/v1/missions'), 60_000);
  if (!data) return null;
  const days = Math.max(1, Math.ceil((data.endsAt - Date.now()) / 86_400_000));
  return (
    <section>
      <div className="row between">
        <h2>{t('Missions this week')}</h2>
        <span className="soft num">
          {facts(count(days, '{n} day left', '{n} days left'), data.weeksDone > 0 && count(data.weeksDone, '{n} week finished', '{n} weeks finished'))}
        </span>
      </div>
      {(rules.starsMission > 0 || rules.starsAllMissions > 0) && (
        <p className="soft row wrap">
          {rules.starsMission > 0 && (
            <span className="row">
              {t('Each finished mission')} <StarAmount amount={rules.starsMission} plus />
            </span>
          )}
          {rules.starsAllMissions > 0 && (
            <span className="row">
              {t('All missions of the week')} <StarAmount amount={rules.starsAllMissions} plus />
            </span>
          )}
        </p>
      )}
      <div className="missions">
        {data.missions.map((m) => {
          const done = Math.min(m.done, m.goal);
          return (
            <div key={m.id} className={done === m.goal ? 'done' : ''}>
              <span className="row between">
                <strong>{MISSION[m.counts](m.goal)}</strong>
                <span className="soft num">{done === m.goal ? t('Done') : t('{done} of {goal}', { done, goal: m.goal })}</span>
              </span>
              <span className="share" aria-hidden>
                <i style={{ width: `${(done / m.goal) * 100}%` }} />
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const badges = (): Record<BadgeId, [LucideIcon, string]> => ({
  'first-win': [Swords, t('First win')],
  'wins-25': [Swords, count(rules.badgeWins1, '{n} win', '{n} wins')],
  'wins-100': [Swords, count(rules.badgeWins2, '{n} win', '{n} wins')],
  'kills-100': [Crosshair, count(rules.badgeKills1, '{n} kill', '{n} kills')],
  'kills-1000': [Crosshair, count(rules.badgeKills2, '{n} kill', '{n} kills')],
  'streak-5': [Flame, count(rules.badgeStreak1, '{n} win in a row', '{n} wins in a row')],
  'streak-10': [Flame, count(rules.badgeStreak2, '{n} win in a row', '{n} wins in a row')],
  gold: [Medal, t('Reached Gold')],
  diamond: [Medal, t('Reached Diamond')],
  summit: [Mountain, t('Climbed every rank')],
  'week-1': [CalendarCheck, t('All missions of a week')],
  'week-10': [CalendarCheck, count(rules.badgeWeeks, 'All missions of {n} week', 'All missions of {n} weeks')],
  champion: [Trophy, t('Event champion')],
  'best-week': [Crown, t('Player of the Week')],
});

export function Badges({ earned }: { earned: readonly BadgeId[] }) {
  const all = badges();
  return (
    <ul className="badges">
      {earned.map((id) => {
        const [Icon, name] = all[id];
        return (
          <li key={id}>
            <Icon size="1.15rem" aria-hidden /> {name}
          </li>
        );
      })}
    </ul>
  );
}
