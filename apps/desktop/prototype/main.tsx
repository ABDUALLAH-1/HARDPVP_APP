// PROTOTYPE, throw away. Question: what should Play look like once Roblox avatars lead and modes are small?
// Three layouts of Play (?variant=A|B|C) plus one version of each other screen that shows avatars (?screen=).
// It stands alone instead of living in Play.tsx so it can be shared as one page without the server.
import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import '../src/ui/styles.css';
import './prototype.css';
import { rankOf, type Rank } from '@hardpvp/shared';
import { IconCalendarEvent, IconChartBar, IconCheck, IconChevronLeft, IconChevronRight, IconCopy, IconMaximize, IconPlus, IconSettings, IconSwords, IconUser, IconUsers, IconX } from '@tabler/icons-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Mark, RankBars, RankIcon, Star, nextRankText } from '../src/ui/brand.tsx';
import builder from './avatars/builder.webp';
import cap from './avatars/cap.webp';
import drum from './avatars/drum.webp';
import green from './avatars/green.webp';
import hat from './avatars/hat.webp';
import horns from './avatars/horns.webp';
import pink from './avatars/pink.webp';

// ------------------------------------------------------------ sample players

interface P { discord: string; roblox: string; id: number; body: string; pfp: string; solo: Rank; team: Rank }
const pfp = (bg: string, art: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${bg}"/>${art}</svg>`)}`;
const at = (bars: number) => rankOf({ bars, played: 40, place: 40 });
const you: P = { discord: 'Abduallah_11', roblox: 'AlexGamer11233', id: 507, body: cap, solo: at(31), team: at(24), pfp: pfp('#0b2a5c', '<circle cx="36" cy="28" r="17" fill="#f4e7b0"/><circle cx="43" cy="23" r="15" fill="#0b2a5c"/><path d="M0 52l16-14 12 9 14-12 22 17v12H0z" fill="#5de0e6"/>') };
const nour: P = { discord: 'Nour', roblox: 'NightOwl_77', id: 42, body: pink, solo: at(44), team: at(39), pfp: pfp('#c2347f', '<path d="M12 22l8-12 9 9h6l9-9 8 12v14a20 20 0 0 1-40 0z" fill="#ffe3f1"/><circle cx="25" cy="32" r="3"/><circle cx="39" cy="32" r="3"/><path d="M29 40l3 3 3-3z"/>') };
const kareem: P = { discord: 'kareem ⚡', roblox: 'Kareem_X', id: 118, body: builder, solo: at(19), team: at(22), pfp: pfp('#f2a71b', '<path d="M36 6L14 36h14l-4 22 24-32H33z" fill="#241a00"/>') };
const rivals: P[] = [
  { discord: 'zed', roblox: 'Zed_Prime', id: 9, body: horns, solo: at(35), team: at(27), pfp: pfp('#23402e', '<path d="M32 8l20 14v20L32 56 12 42V22z" fill="#8fe0ad"/><circle cx="32" cy="32" r="8" fill="#23402e"/>') },
  { discord: 'Mr. Chicken', roblox: 'DrumstickKing', id: 260, body: drum, solo: at(20), team: at(25), pfp: pfp('#b3261e', '<circle cx="32" cy="34" r="18" fill="#fff"/><path d="M26 14c0-8 12-8 12 0v6H26z" fill="#ffb3ad"/><circle cx="26" cy="31" r="3"/><circle cx="38" cy="31" r="3"/><path d="M28 38h8l-4 7z" fill="#f2a71b"/>') },
  { discord: 'Eli', roblox: 'EliTheHat', id: 733, body: hat, solo: at(28), team: at(23), pfp: pfp('#ece5d6', '<path d="M8 42h48v5H8zM18 40c0-20 4-24 14-22 10-2 14 2 14 22z" fill="#5a4632"/>') },
];
const more: P[] = [
  { discord: 'Ghost', roblox: 'Ghost77', id: 61, body: green, solo: at(40), team: at(30), pfp: pfp('#3d3a63', '<path d="M16 54V28a16 16 0 0 1 32 0v26l-6-5-5 5-5-5-5 5-5-5z" fill="#fff"/><circle cx="26" cy="29" r="3"/><circle cx="38" cy="29" r="3"/>') },
  { discord: 'viper', roblox: 'Viper', id: 15, body: green, solo: at(40), team: at(30), pfp: pfp('#0f5b52', '<path d="M12 20h40L32 54z" fill="#b8f5d8"/><path d="M22 28l8 5M42 28l-8 5" stroke="#0f5b52" stroke-width="4"/>') },
  { discord: 'Lynx', roblox: 'LynxPlays', id: 302, body: green, solo: at(40), team: at(30), pfp: pfp('#7a4b1d', '<path d="M12 12l12 10h16l12-10-4 28-16 14-16-14z" fill="#ffd9a3"/><circle cx="25" cy="33" r="3"/><circle cx="39" cy="33" r="3"/>') },
];

// ------------------------------------------------------------ shared pieces

const Pfp = ({ p, size = '2.4rem' }: { p: P; size?: string }) => <img className="avatar" style={{ '--size': size } as CSSProperties} src={p.pfp} alt="" />;
/** Discord name first, then the Roblox account it belongs to, then the ID. */
function Name({ p, big, center }: { p: P; big?: boolean; center?: boolean }) {
  return (
    <span className={`pname ${big ? 'big' : ''} ${center ? 'center' : ''}`}>
      <strong className="cut">{p.discord}</strong>
      <span className="handle"><span className="cut">@{p.roblox}</span><b className="num">#{p.id}</b></span>
    </span>
  );
}
const Body = ({ p, style, className = '' }: { p: P; style?: CSSProperties; className?: string }) => <img className={`pbody ${className}`} src={p.body} alt={`${p.discord}'s Roblox avatar`} style={style} draggable={false} />;

const MODES = ['1v1', '2v2', '3v3'] as const;
type Mode = (typeof MODES)[number];
interface PlayState {
  party: P[]; add: () => void; drop: (p: P) => void;
  modes: Mode[]; toggle: (m: Mode) => void; ranked: boolean; setRanked: (r: boolean) => void;
  since: number | null; search: () => void; clock: string;
}
const fits = (m: Mode, s: PlayState) => Number(m[0]) >= s.party.length;

function Ranked({ s }: { s: PlayState }) {
  return (
    <div className="choice" role="group" aria-label="Kind of match">
      {[true, false].map((r) => <button type="button" className="shear" key={String(r)} aria-pressed={s.ranked === r} disabled={s.since !== null} onClick={() => s.setRanked(r)}>{r ? 'Ranked' : 'Unranked'}</button>)}
    </div>
  );
}
function ModeChips({ s }: { s: PlayState }) {
  return (
    <div className="chips" role="group" aria-label="Modes">
      {MODES.map((m) => <button type="button" className="shear score" key={m} aria-pressed={s.modes.includes(m) && fits(m, s)} disabled={s.since !== null || !fits(m, s)} title={fits(m, s) ? '' : 'Your party is too big'} onClick={() => s.toggle(m)}>{m}</button>)}
    </div>
  );
}
const SearchButton = ({ s, wide }: { s: PlayState; wide?: boolean }) => (
  <button type="button" className={`action shear big ${s.since === null ? '' : 'stop'}`} style={wide ? { width: '100%' } : { minWidth: '19rem' }} onClick={s.search}>{s.since === null ? 'Search' : 'Stop searching'}</button>
);

// ------------------------------------------------------------ A: lanes cut at the angle of the logo

function PlayA({ s }: { s: PlayState }) {
  const [me, left, right] = s.party;
  return (
    <div className="A">
      <div className="lanes">
        {[left, me, right].map((p, i) => (
          <div className={`lane ${i === 1 ? 'mine' : ''} ${p ? '' : 'free'}`} key={i} style={{ '--n': i } as CSSProperties}>
            <span className="shear pane" />
            {p ? (
              <>
                <Body p={p} />
                <div className="tag">
                  <Pfp p={p} size="2.9rem" />
                  <Name p={p} />
                </div>
                <span className="lrank"><RankIcon rank={p.team} size="3.4rem" />{p.team.label}</span>
                {i !== 1 && s.since === null && <button type="button" className="out" aria-label={`Remove ${p.discord}`} onClick={() => s.drop(p)}><IconX size="1.2rem" /></button>}
              </>
            ) : (
              <button type="button" className="invite" disabled={s.since !== null} onClick={s.add}><IconPlus size="2.6rem" stroke={1.6} /> Invite a friend</button>
            )}
          </div>
        ))}
      </div>
      <div className="controls">
        <Ranked s={s} />
        <ModeChips s={s} />
        <span className="grow">{s.since !== null && <span className="row"><span className="soft">Searching</span><span className="score num clock">{s.clock}</span></span>}</span>
        <SearchButton s={s} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------ B: one shared floor, the whole screen

function PlayB({ s }: { s: PlayState }) {
  const [me, left, right] = s.party;
  const chosen = s.modes.filter((m) => fits(m, s));
  return (
    <div className="B">
      <i className="beam" /><i className="beam two" />
      <span className="score num ghost" aria-hidden>{s.since === null ? (chosen[0] ?? '') : s.clock}</span>
      <div className="rail">
        <Ranked s={s} />
        {MODES.map((m) => {
          const rank = m === '1v1' ? you.solo : you.team;
          return (
            <button type="button" key={m} className="railmode" aria-pressed={chosen.includes(m)} disabled={s.since !== null || !fits(m, s)} onClick={() => s.toggle(m)}>
              <span className="score">{m}</span>
              <span className="soft">{fits(m, s) ? rank.label : 'Party too big'}</span>
            </button>
          );
        })}
      </div>
      <div className="floor">
        {[left, me, right].map((p, i) => p ? (
          <div className={`stand ${i === 1 ? 'mine' : ''}`} key={p.id}>
            <Body p={p} />
            <Name p={p} center />
          </div>
        ) : (
          <button type="button" className="stand empty-spot" key={i} disabled={s.since !== null} onClick={s.add}><span><IconPlus size="2rem" /></span>Invite a friend</button>
        ))}
      </div>
      <div className="go"><SearchButton s={s} /><span className="soft">{s.since === null ? 'Best of 5' : 'You can close this and keep playing'}</span></div>
    </div>
  );
}

// ------------------------------------------------------------ C: compact, you on one side and the choices on the other

function PlayC({ s }: { s: PlayState }) {
  return (
    <div className="C">
      <div className="hero"><span className="shear pane" /><Body p={you} /></div>
      <div className="side-c">
        <div className="row between"><Name p={you} big /><Ranked s={s} /></div>
        <div className="moderows">
          {MODES.map((m) => {
            const rank = m === '1v1' ? you.solo : you.team;
            const on = s.modes.includes(m) && fits(m, s);
            return (
              <button type="button" className="moderow" key={m} aria-pressed={on} disabled={s.since !== null || !fits(m, s)} onClick={() => s.toggle(m)}>
                <span className="tick">{on && <IconCheck size="1.2rem" stroke={3} />}</span>
                <span className="score">{m}</span>
                <RankIcon rank={rank} size="3rem" />
                <span className="grow"><strong>{rank.label}</strong><RankBars rank={rank} /></span>
                <span className="soft right-c">{fits(m, s) ? nextRankText(rank) : 'Party too big'}</span>
              </button>
            );
          })}
        </div>
        <div className="mates">
          {[1, 2].map((i) => s.party[i] ? (
            <div className="slot" key={i}><Pfp p={s.party[i]!} /><span className="grow"><Name p={s.party[i]!} /></span>{s.since === null && <button type="button" aria-label="Remove" onClick={() => s.drop(s.party[i]!)}><IconX size="1.1rem" /></button>}</div>
          ) : (
            <button type="button" className="slot open" key={i} disabled={s.since !== null} onClick={s.add}><IconPlus size="1.3rem" /> Invite a friend</button>
          ))}
        </div>
        <div className="row" style={{ gap: '1.5rem' }}>{s.since !== null && <span className="score num clock">{s.clock}</span>}<SearchButton s={s} wide /></div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ the other screens

function Found() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step === 0 || step > 3) return;
    const t = setTimeout(() => setStep(step + 1), 700);
    return () => clearTimeout(t);
  }, [step]);
  return (
    <div className="found">
      <div className="half us"><div className="trio">{[nour, you, kareem].map((p, i) => <div key={p.id} className={i === 1 ? 'front' : ''}><Body p={p} className={i !== 1 || step > 0 ? '' : 'waiting'} /><Name p={p} center /></div>)}</div></div>
      <div className="half them"><div className="trio">{rivals.map((p, i) => {
        const shown = step > i + 1;
        return <div key={p.id} className={i === 1 ? 'front' : ''}>{shown ? <Body p={p} className="land" /> : <img className="pbody shadow" src={green} alt="Hidden opponent" />}{shown ? <Name p={p} center /> : <span className="pname center"><strong className="soft">Not ready yet</strong></span>}</div>;
      })}</div></div>
      <div className="fhead"><h1>{step > 3 ? 'Everyone is ready' : 'Match found'}</h1><span>3v3 ranked</span></div>
      <div className="fbar">
        {step === 0 ? <button type="button" className="action shear big" onClick={() => setStep(1)}>Accept with F1</button> : <button type="button" className="quiet" onClick={() => setStep(0)}>Play this again</button>}
        <div className="meter" style={{ width: '26rem' }}><i className={step === 0 ? 'drain' : ''} /></div>
      </div>
    </div>
  );
}

function Result() {
  const to = at(26);
  const team = [{ p: nour, k: 5, d: 3 }, { p: you, k: 8, d: 2 }, { p: kareem, k: 3, d: 3 }];
  const foes = rivals.map((p, i) => ({ p, k: [4, 2, 2][i]!, d: [5, 6, 5][i]! }));
  return (
    <div className="result">
      <span className="score huge">Victory</span>
      <div className="podium">
        {team.map(({ p, k, d }, i) => (
          <div key={p.id} className={i === 1 ? 'best' : ''}>
            <Body p={p} />
            <div className="card">
              {i === 1 && <span className="mvp"><Star fill="#000" /> Best player</span>}
              <Name p={p} center />
              <span className="kd"><span><b className="score num">{k}</b> kills</span><span><b className="score num">{d}</b> deaths</span></span>
            </div>
          </div>
        ))}
      </div>
      <div className="rside">
        <div className="tally"><span className="score us">3</span><span className="score">1</span></div>
        <div className="stack" style={{ gap: '.5rem' }}>
          <span className="row"><RankIcon rank={to} size="5rem" /><span className="grow"><span className="row between"><strong style={{ fontSize: '1.4rem' }}>{to.label}</strong><strong className="score" style={{ color: 'var(--ice)' }}>+2 bars</strong></span><RankBars rank={to} className="tall" /></span></span>
          <span className="soft">{nextRankText(to)}</span>
        </div>
        <div className="list">{foes.map(({ p, k, d }) => <div className="person" key={p.id}><Pfp p={p} /><span className="grow"><Name p={p} /></span><span className="num soft">{k} / {d}</span></div>)}</div>
        <div className="row"><button type="button" className="action shear">Search again</button><button type="button" className="quiet" style={{ minHeight: '3.25rem' }}>Close</button></div>
      </div>
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="copy" onClick={() => { navigator.clipboard?.writeText(value).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1200); }}>
      <span className="faint">{label}</span><span className="num">{value}</span>{done ? <IconCheck size="1.1rem" color="var(--ice)" /> : <IconCopy size="1.1rem" />}
    </button>
  );
}
function Profile() {
  const figures: [string, string][] = [['Wins', '61'], ['Losses', '38'], ['Kills', '402'], ['Deaths', '291'], ['K/D', '1.38'], ['Best streak', '7']];
  return (
    <div className="C prof">
      <div className="hero"><span className="shear pane" /><Body p={you} /></div>
      <div className="side-c">
        <div className="row" style={{ gap: '1.2rem' }}><Pfp p={you} size="5rem" /><span className="grow"><Name p={you} big /></span></div>
        <p className="soft">Bio goes here. Joined 3 months ago.</p>
        <div className="ladders2">{(['solo', 'team'] as const).map((l) => <div className="row" key={l}><RankIcon rank={you[l]} size="5.6rem" /><span className="grow stack" style={{ gap: '.35rem' }}><span className="row between"><strong style={{ fontSize: '1.25rem' }}>{you[l].label}</strong><span className="soft">{l === 'solo' ? '1v1' : '2v2 and 3v3'}</span></span><RankBars rank={you[l]} /><span className="soft">{nextRankText(you[l])}</span></span></div>)}</div>
        <dl className="figs num">{figures.map(([k, v]) => <div key={k}><dd className="score">{v}</dd><dt>{k}</dt></div>)}</dl>
        <div className="private"><span className="faint">Only you and staff see this</span><div className="copies"><CopyRow label="ID" value="507" /><CopyRow label="Discord username" value="abduallah.11" /><CopyRow label="Discord ID" value="100000000000000507" /></div></div>
      </div>
    </div>
  );
}

function Board() {
  const top = [nour, rivals[0]!, you];
  const rest = [kareem, rivals[1]!, rivals[2]!, ...more];
  const hard = rankOf({ bars: 140, played: 60, place: 1 });
  return (
    <div className="boardp">
      <div className="top3">{[1, 0, 2].map((i) => <div key={i} className={`place p${i + 1}`}><Body p={top[i]!} /><div className="step"><span className="score">{i + 1}</span><Name p={top[i]!} center /><span className="row" style={{ gap: '.4rem' }}><RankIcon rank={hard} size="2.4rem" /><strong className="num">{[131, 126, 122][i]} bars</strong></span></div></div>)}</div>
      <div className="blist">
        <div className="tabs">{['1v1 rank', 'Team rank', 'Wins', 'Kills', 'K/D', 'Win streak'].map((t, i) => <button type="button" key={t} aria-selected={i === 0}>{t}</button>)}</div>
        <div className="list">{rest.map((p, i) => <div className="person" key={p.id}><span className="score" style={{ width: '2rem', fontSize: '1.2rem' }}>{i + 4}</span><Pfp p={p} /><span className="grow"><Name p={p} /></span><RankIcon rank={hard} size="2.6rem" /><span className="num soft" style={{ width: '6rem' }}>{37 - i} / {23 + i}</span><strong className="num" style={{ width: '5.5rem', textAlign: 'right' }}>{118 - i * 4} bars</strong></div>)}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ the frame around it

const SCREENS = [['play', 'Play'], ['found', 'Match found'], ['result', 'Result'], ['profile', 'Profile'], ['board', 'Leaderboard']] as const;
type Screen = (typeof SCREENS)[number][0];
const VARIANTS = { A: 'Lanes', B: 'Stage', C: 'Compact' } as const;
type Variant = keyof typeof VARIANTS;
const DOCK = [['play', 'Play', IconSwords], ['board', 'Leaderboard', IconChartBar], ['profile', 'Profile', IconUser], [null, 'Friends', IconUsers], [null, 'Events', IconCalendarEvent], [null, 'Settings', IconSettings]] as const;

// The start view comes from the hash, such as #play-b, because shared pages keep only the hash.
const start = location.hash.slice(1).split('-');

function App() {
  const [screen, setScreen] = useState<Screen>(SCREENS.find(([k]) => k === start[0])?.[0] ?? 'play');
  const [variant, setVariant] = useState<Variant>((start[1]?.toUpperCase() as Variant) in VARIANTS ? (start[1]!.toUpperCase() as Variant) : 'A');
  const [party, setParty] = useState<P[]>([you, nour]);
  const [modes, setModes] = useState<Mode[]>(['2v2', '3v3']);
  const [ranked, setRanked] = useState(true);
  const [since, setSince] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [scale, setScale] = useState(1);

  useEffect(() => { history.replaceState(null, '', `#${screen}${screen === 'play' ? `-${variant.toLowerCase()}` : ''}`); }, [screen, variant]);
  useEffect(() => { if (since === null) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, [since]);
  useEffect(() => {
    const fit = () => setScale(Math.min(innerWidth / 1600, (innerHeight - (document.querySelector('.switch')?.clientHeight ?? 64)) / 900));
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  }, []);
  const cycle = (by: number) => { const all = Object.keys(VARIANTS) as Variant[]; setScreen('play'); setVariant((v) => all[(all.indexOf(v) + by + all.length) % all.length]!); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') cycle(-1); if (e.key === 'ArrowRight') cycle(1); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);

  const secs = since === null ? 0 : Math.floor((Date.now() - since) / 1000);
  const s: PlayState = {
    party, modes, ranked, since,
    add: () => setParty((p) => [...p, ...[nour, kareem].filter((x) => !p.includes(x)).slice(0, 1)]),
    drop: (x) => setParty((p) => p.filter((y) => y !== x)),
    toggle: (m) => setModes((all) => { const next = all.includes(m) ? all.filter((x) => x !== m) : [...all, m]; return next.some((x) => Number(x[0]) >= party.length) ? next : all; }),
    setRanked, search: () => setSince((x) => (x === null ? Date.now() : null)),
    clock: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
  };
  // A party that outgrows every chosen mode moves to the smallest mode that holds it.
  useEffect(() => { if (!modes.some((m) => Number(m[0]) >= party.length)) setModes([MODES[party.length - 1]!]); }, [party, modes]);

  const full = screen === 'found' || screen === 'result';
  const views: Record<Screen, ReactNode> = {
    play: variant === 'A' ? <PlayA s={s} /> : variant === 'B' ? <PlayB s={s} /> : <PlayC s={s} />,
    found: <Found />, result: <Result />, profile: <Profile />, board: <Board />,
  };
  return (
    <>
      <div className="fit" style={{ width: 1600 * scale, height: 900 * scale }}>
        <div className="game" style={{ transform: `scale(${scale})` }}>
          <div className={full ? 'cover' : 'over'}>
            {!full && <div className="plate shear num hudp"><Mark className="mark" /><span>24<span className="faint"> / 60</span></span><span className="row soft" style={{ gap: '.4rem' }}><span className="key">F1</span> Close</span></div>}
            {views[screen]}
            {!full && <nav className="dock" aria-label="Menu">{DOCK.map(([k, label, Icon]) => <button type="button" className="shear" key={label} aria-current={screen === k ? 'page' : undefined} onClick={() => k && setScreen(k)}><Icon size="1.55rem" stroke={1.8} />{label}</button>)}</nav>}
          </div>
        </div>
      </div>
      <div className="switch">
        <button type="button" aria-label="Previous Play layout" onClick={() => cycle(-1)}><IconChevronLeft size={18} /></button>
        {(Object.keys(VARIANTS) as Variant[]).map((v) => <button type="button" key={v} aria-pressed={screen === 'play' && variant === v} onClick={() => { setScreen('play'); setVariant(v); }}>{v} {VARIANTS[v]}</button>)}
        <button type="button" aria-label="Next Play layout" onClick={() => cycle(1)}><IconChevronRight size={18} /></button>
        <i />
        {SCREENS.slice(1).map(([k, label]) => <button type="button" key={k} aria-pressed={screen === k} onClick={() => setScreen(k)}>{label}</button>)}
        <button type="button" aria-label="Full screen" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}><IconMaximize size={18} /></button>
        <small>Prototype with sample players and scores</small>
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
