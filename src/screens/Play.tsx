import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cityOf, hillsOf } from '../data/city.ts';
import { TEAM_LIMIT } from '../data/balance.ts';
import { HELP } from '../data/help.ts';
import { say } from '../data/places.ts';
import { advise } from '../lib/advice.ts';
import { placesFor, priceAt, takeFor, type Convertible } from '../lib/build.ts';
import { describe, FACILITY, LINK, nextStep, siteName, thePlace, type News } from '../lib/describe.ts';
import { buzz, playSound } from '../lib/sound.ts';
import { workerName } from '../lib/teams.ts';
import { rideChoices } from '../lib/transport.ts';
import type { Session, SessionUi } from '../net/session.ts';
import { ZOOM } from '../render/camera.ts';
import { colorOf } from '../render/palette.ts';
import { NOTHING, Stage, type Hit } from '../render/stage.ts';
import { canPay } from '../sim/sim.ts';
import { NEUTRAL, type Command, type LinkKind } from '../sim/types.ts';
import type { TeamView, View } from '../sim/view.ts';
import BuildSheet from '../ui/BuildSheet.tsx';
import Coach from '../ui/Coach.tsx';
import Cost from '../ui/Cost.tsx';
import HelpList from '../ui/HelpList.tsx';
import Icon from '../ui/Icon.tsx';
import { Lines } from '../ui/lines.ts';
import MenuSheet from '../ui/MenuSheet.tsx';
import Minimap from '../ui/Minimap.tsx';
import MissionSheet from '../ui/MissionSheet.tsx';
import Results from '../ui/Results.tsx';
import { plan } from '../ui/shadow.ts';
import RivalsSheet from '../ui/RivalsSheet.tsx';
import SiteSheet from '../ui/SiteSheet.tsx';
import TeamBar from '../ui/TeamBar.tsx';
import TeamPanel from '../ui/TeamPanel.tsx';
import TopBar from '../ui/TopBar.tsx';
import WorkerPanel from '../ui/WorkerPanel.tsx';

interface Props {
  session: Session;
  ui: SessionUi;
  view: View;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  onLeave: () => void;
}

/** What the next tap on the map is for, when it is not just looking or sending. */
type Mode =
  | { t: 'ride' | 'load' | 'move' | 'collect' }
  | { t: 'link'; kind: LinkKind; from: number; to: number }
  | { t: 'depot'; site: number }
  | { t: 'join'; team: number }
  /** Choose which building becomes this. */
  | { t: 'convert'; facility: Convertible; site: number }
  /** Wreck a bridge or link; asks once more, because it cannot be taken back. */
  | { t: 'cut'; team: number; bridge: number; edge: number };

type Sheet = 'mission' | 'rivals' | 'build' | 'menu' | 'help' | 'site';

const NEWS_MS = 5200;

export default function Play({ session, ui, view, muted, onMuted, onLeave }: Props) {
  const { place } = ui.settings;
  const city = cityOf(place);
  const ground = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [lines] = useState(() => new Lines(city));
  const [team, setTeam] = useState(-1);
  const [site, setSite] = useState(-1);
  const [mode, setMode] = useState<Mode | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>('mission');
  const [begun, setBegun] = useState(false);
  const [undo, setUndo] = useState<{ team: number; id: number } | null>(null);
  const [news, setNews] = useState<Array<News & { id: number }>>([]);
  /** Advice is on from the start; whoever hides it finds it again in the mission. */
  const [advised, setAdvised] = useState(true);
  const [worker, setWorker] = useState(-1);
  const [tab, setTab] = useState('units');
  const [point, setPoint] = useState<{ x: number; y: number; team: number; until: number } | null>(null);
  const [broken, setBroken] = useState(false);

  const mine = view.teams.filter((t) => t.owner === view.me);
  const chosen = mine.find((t) => t.id === team);
  const own = view.own.find((o) => o.id === team);
  const staff = view.workers.find((w) => w.id === worker && w.owner === view.me);
  const ownStaff = view.staff.find((w) => w.id === worker);
  const driver = chosen && view.staff.find((w) => w.lift === chosen.id);
  const vehicle = driver && view.workers.find((w) => w.id === driver.id);
  const rides = (mode?.t === 'load' || mode?.t === 'ride') && (chosen || staff)
    ? rideChoices(view, (chosen ?? staff)!, mode.t === 'load') : [];
  const sources = mode?.t === 'collect' ? view.sites.flatMap((s, i) =>
    s.owner === view.me && !s.facility && city.sites[i].kind in view.goods ? [i] : []) : [];
  const step = useMemo(() => nextStep(view, city), [view, city]);
  const advice = useMemo(() => (advised ? advise(view, city) : null), [advised, view, city]);
  const out = view.players[view.me].out;

  const send = useCallback(
    (c: Command) => {
      session.send(c);
      if (c.t === 'go' || c.t === 'chase' || c.t === 'cut') {
        playSound('order');
        buzz(12);
        if (!c.queue) setUndo({ team: c.team, id: performance.now() });
      } else playSound('tap');
    },
    [session],
  );

  // ---- the map itself
  useEffect(() => {
    const s = new Stage(ground.current!, over.current!, city, hillsOf(place));
    stage.current = s;
    setBroken(!s.works);
    const v = session.getView()!;
    const home = v.sites.findIndex((x) => x.owner === v.me && x.facility === 'hq');
    if (home >= 0) s.look(city.sites[home].x, city.sites[home].y, ZOOM.district, true);
    return () => {
      stage.current = null;
      s.dispose();
    };
  }, [city, place, session]);

  const lookAt = useCallback(
    (id: number) => stage.current?.look(city.sites[id].x, city.sites[id].y, Math.max(stage.current.cam.zoom, ZOOM.district)),
    [city],
  );

  // ---- taps
  const order = (hit: Hit, queue: boolean) => {
    const rival = hit.teams.map((id) => view.teams.find((t) => t.id === id)!).find((t) => t.owner !== view.me && t.owner !== NEUTRAL);
    if (rival) {
      send({ t: 'chase', team, target: rival.id, queue });
      return;
    }
    if (hit.site >= 0) {
      send({ t: 'go', team, node: -1, site: hit.site, queue });
      stage.current?.mark(city.sites[hit.site].x, city.sites[hit.site].y);
      return;
    }
    const link = view.links.find((l) => l.edge === hit.link && l.owner !== view.me);
    if ((hit.bridge > 0 && view.bridges[hit.bridge - 1] > 0) || link) {
      if (chosen!.kinds.includes('breachers')) {
        setMode({ t: 'cut', team, bridge: hit.bridge, edge: link && !hit.bridge ? link.edge : -1 });
        return;
      }
    }
    send({ t: 'go', team, node: hit.node, site: -1, queue });
    stage.current?.mark(city.nodes[hit.node].x, city.nodes[hit.node].y);
  };

  /** Pick a van or crew, or nobody. */
  const pickWorker = (id: number) => {
    setPoint(null);
    setWorker(id);
    setTeam(-1);
    setSite(-1);
    setSheet(null);
    setMode(null);
    playSound('tap');
  };

  const board = (id: number) => {
    const c = rides.find((option) => option.id === id)?.order;
    if (!c) return;
    send(c);
    if (c.t === 'pickup') select(mine.find((t) => t.id === c.team));
    setMode(null);
  };

  const orderWorker = (hit: Hit, moving = false) => {
    const { kind, id } = staff!;
    if (!moving && kind === 'crew' && hit.site >= 0 && view.sites[hit.site].owner === view.me) {
      setWorker(-1);
      setSite(hit.site);
      setSheet('site');
      return;
    }
    if (ownStaff && ownStaff.lift >= 0) send({ t: 'go', team: ownStaff.lift, node: hit.node, site: hit.site });
    else if (moving && hit.site >= 0) send({ t: 'drive', worker: id, node: city.sites[hit.site].node, site: -1 });
    else send({ t: 'drive', worker: id, node: hit.node, site: hit.site });
    const at = hit.site >= 0 ? city.sites[hit.site] : city.nodes[hit.node];
    stage.current?.mark(at.x, at.y);
  };

  const select = (t: TeamView | undefined) => {
    setPoint(null);
    setTeam(t?.id ?? -1);
    setWorker(-1);
    setSite(-1);
    setSheet(null);
    setMode(null);
    playSound('tap');
  };

  const tap = (hit: Hit) => {
    if (sheet && sheet !== 'site') {
      if (begun) setSheet(null);
      return;
    }
    if (out || view.over) return;
    const ours = hit.teams.find((id) => mine.some((t) => t.id === id));
    if (mode?.t === 'ride' || mode?.t === 'load') {
      const target = [...hit.workers, ...hit.teams].find((id) => rides.some((r) => r.id === id && r.order));
      if (target !== undefined) board(target);
      return;
    }
    if (mode?.t === 'move' || mode?.t === 'collect') {
      if (mode.t === 'collect' && !sources.includes(hit.site)) return;
      setMode(null);
      if (staff) orderWorker(hit, mode.t === 'move');
      else if (chosen) order(hit, false);
      return;
    }
    if (mode?.t === 'join') {
      if (ours !== undefined && ours !== mode.team) join(ours);
      return;
    }
    if (mode?.t === 'depot') {
      const s = hit.site >= 0 ? view.sites[hit.site] : null;
      if (s?.owner === view.me && (s.facility === 'hq' || s.facility === 'depot')) {
        send({ t: 'route', from: mode.site, to: hit.site });
        setMode(null);
      }
      return;
    }
    if (mode?.t === 'convert') {
      if (hit.site >= 0 && placesFor(view, city, mode.facility).includes(hit.site)) {
        setMode({ ...mode, site: hit.site });
        playSound('tap');
      } else if (hit.site >= 0 && mode.site < 0) {
        setMode(null);
        setSite(hit.site);
        setSheet('site');
      }
      return;
    }
    if (mode?.t === 'link') {
      const at = hit.site >= 0 ? city.sites[hit.site].node : hit.node;
      setMode(mode.from < 0 ? { ...mode, from: at } : { ...mode, to: at === mode.from ? -1 : at });
      playSound('tap');
      return;
    }
    if (mode) setMode(null);
    if (hit.workers.length > 0) return pickWorker(hit.workers[0] === worker ? -1 : hit.workers[0]);
    if (ours !== undefined && ours !== team) return select(mine.find((t) => t.id === ours));
    if (staff) return orderWorker(hit);
    if (chosen) {
      if (ours === team && hit.site < 0) return select(undefined);
      return order(hit, false);
    }
    setSite(hit.site);
    setSheet(hit.site >= 0 ? 'site' : null);
    if (hit.site >= 0) {
      playSound('tap');
    }
  };

  const hold = (hit: Hit) => {
    if (mode || out || view.over || (sheet && sheet !== 'site')) return;
    buzz(25);
    if (chosen) order(hit, true);
    else {
      send({ t: 'ping', x: hit.x, y: hit.y });
      stage.current?.mark(hit.x, hit.y, colorOf(view.me));
    }
  };

  const join = (into: number) => {
    if (mode?.t !== 'join') return;
    send({ t: 'merge', team: mode.team, into });
    setMode(null);
    setTeam(into);
  };

  const preview = useMemo(() => (mode?.t === 'link' && mode.from >= 0 && mode.to >= 0 ? plan(city, view, mode.kind, mode.from, mode.to) : null), [mode, city, view]);

  // ---- hand the stage what to draw and whom to call
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.onTap = tap;
    s.onHold = hold;
    s.onSecond = (hit) => mode ? setMode(null) : chosen ? order(hit, false) : staff && orderWorker(hit, true);
    let choices: number[] | null = null;
    if (mode?.t === 'collect') choices = sources;
    if (mode?.t === 'depot') choices = view.sites.flatMap((x, i) => (x.owner === view.me && (x.facility === 'hq' || x.facility === 'depot') ? [i] : []));
    if (mode?.t === 'link' && mode.kind === 'track') choices = view.sites.flatMap((x, i) => (x.owner === view.me && city.sites[i].node !== mode.from ? [i] : []));
    if (mode?.t === 'convert') choices = mode.site >= 0 ? [mode.site] : takeFor(view, city, mode.facility);
    const { link } = typeof preview === 'object' && preview ? preview : { link: null };
    const ends = mode?.t === 'link' && mode.from >= 0 && mode.to >= 0 ? [city.nodes[mode.from], city.nodes[mode.to]] : null;
    s.highlights = {
      ...NOTHING, team, worker, point: point && performance.now() < point.until ? point : null, site: sheet === 'site' ? site : -1, targets: out ? [] : step.sites, choices,
      start: mode?.t === 'link' ? mode.from : -1,
      plan: mode?.t === 'link' && ends
        ? { kind: mode.kind, ok: link !== null, points: link && link.points.length > 0 ? [ends[0].x, ends[0].y, ...link.points, ends[1].x, ends[1].y] : [ends[0].x, ends[0].y, ends[1].x, ends[1].y] }
        : null,
      lines: lines.build(view, ownStaff?.lift ?? team, sheet === 'site' ? site : -1),
    };
    s.update(view);
    // Fixed, whatever is open: the map must not jump when a panel does.
    const side = bottom.current!.offsetLeft > 0 && bottom.current!.getBoundingClientRect().right >= s.cam.width - 1;
    s.cover(top.current?.getBoundingClientRect().bottom ?? 0, side ? bottom.current!.offsetWidth : 0, side ? 0 : 174);
  });

  useEffect(() => {
    if (sheet !== 'site' || site < 0) return;
    const panel = bottom.current?.querySelector('.site');
    if (!panel) return;
    const resize = new ResizeObserver(() => {
      if (!stage.current?.cam.right) stage.current?.uncover(site, panel.getBoundingClientRect().top);
    });
    resize.observe(panel);
    return () => resize.disconnect();
  }, [sheet, site]);

  // ---- news
  useEffect(
    () =>
      session.onEvents((events) => {
        const v = session.getView();
        if (!v) return;
        const fresh = events.flatMap((e) => {
          const item = describe(e, v, city);
          return item ? [{ ...item, id: performance.now() + Math.random() }] : [];
        });
        if (events.some((e) => e.t === 'over')) {
          playSound(v.winners.includes(v.me) ? 'won' : 'lost');
          setSheet(null);
          setMode(null);
        }
        if (fresh.length === 0) return;
        for (const n of fresh) {
          if (n.sound) playSound(n.sound);
          if (n.tone === 'bad' && n.at) buzz([40, 50, 40]);
          if (n.at) stage.current?.mark(n.at.x, n.at.y, n.tone === 'bad' ? '#ff8080' : '#ffffff');
        }
        setNews((old) => {
          const texts = new Set(fresh.map((n) => n.text));
          return [...old.filter((n) => !texts.has(n.text)), ...fresh].sort((a, b) => Number(b.loud ?? false) - Number(a.loud ?? false) || b.id - a.id).slice(0, 2);
        });
      }),
    [session, city],
  );
  useEffect(() => {
    if (news.length === 0) return;
    const timer = window.setInterval(() => setNews((n) => n.filter((x) => performance.now() - x.id < NEWS_MS)), 500);
    return () => clearInterval(timer);
  }, [news]);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 3000);
    return () => clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    if (!point) return;
    const timer = window.setTimeout(() => setPoint(null), 7000);
    return () => clearTimeout(timer);
  }, [point]);

  // ---- a player alone stops the clock by opening a menu or reading the briefing
  useEffect(() => {
    session.pause(sheet === 'menu' || sheet === 'help' || (!begun && sheet === 'mission'));
  }, [session, sheet, begun]);

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const ask = () => {
      if (document.hidden) return;
      navigator.wakeLock?.request('screen').then((l) => (done ? void l.release() : (lock = l)), () => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      const list = [...mine].sort((a, b) => a.id - b.id);
      if (n >= 1 && n <= list.length) {
        if (mode?.t === 'load' || mode?.t === 'ride') board(list[n - 1].id);
        else select(list[n - 1]);
      }
      else if (e.key === 'Escape') {
        if (begun) setSheet(null);
        setMode(null);
        setTeam(-1);
        setWorker(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        stage.current?.toggleZoom();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  /** Into the choice of a building for this, with the best one in the middle of the screen. */
  const chooseFor = (facility: Convertible) => {
    const [best = -1] = placesFor(view, city, facility);
    const [other = -1] = takeFor(view, city, facility);
    setMode({ t: 'convert', facility, site: best });
    setSheet(null);
    setTeam(-1);
    setWorker(-1);
    if (best >= 0 || other >= 0) lookAt(best >= 0 ? best : other);
  };

  const show = () => {
    if (!advice?.at) return;
    setMode(null);
    stage.current?.look(advice.at.x, advice.at.y, Math.max(stage.current.cam.zoom, ZOOM.district));
    setPoint({ x: advice.at.x, y: advice.at.y, team: advice.team, until: performance.now() + 7000 });
    playSound('tap');
  };
  const doIt = () => {
    if (!advice) return;
    for (const c of advice.act) send(c);
    show();
  };

  const close = () => {
    if (sheet === 'mission') setBegun(true);
    setSheet(null);
    setSite(-1);
  };
  const barTeam = (t: TeamView) => {
    if (mode?.t === 'load' || mode?.t === 'ride') return board(t.id);
    if (mode?.t === 'join') return t.id === mode.team ? setMode(null) : join(t.id);
    if (t.id === team && !sheet) {
      // A second tap goes there.
      const at = stage.current?.whereIs(t.id);
      if (at) stage.current?.look(at.x, at.y, Math.max(stage.current.cam.zoom, ZOOM.district));
      return;
    }
    select(t);
  };
  const barWorker = (id: number) => {
    if (mode?.t === 'load' || mode?.t === 'ride') return board(id);
    if (id !== worker || sheet) return pickWorker(id);
    const at = stage.current?.whereIs(id);
    if (at) stage.current?.look(at.x, at.y, Math.max(stage.current.cam.zoom, ZOOM.district));
  };

  const showResults = view.over && sheet !== 'help';
  const [hidden, setHidden] = useState(false);

  return (
    <main className="play">
      <canvas ref={ground} aria-hidden="true" />
      <canvas ref={over} className="over" role="img" aria-label={`Map of ${city.file.name}`} />
      {broken && <p className="broken">This browser cannot draw the city. The game needs WebGL 2.</p>}

      <div className="top-area">
        <div ref={top}>
          <TopBar view={view} step={step} onMission={() => { setMode(null); setSheet(sheet === 'mission' && begun ? null : 'mission'); }} onMenu={() => { setMode(null); setSheet('menu'); }} />
        </div>
        <div className="news" role="status">
          {!view.over && news.map((n) => (
            <button key={n.id} type="button" className={n.tone} onClick={() => n.at && stage.current?.look(n.at.x, n.at.y, Math.max(stage.current.cam.zoom, ZOOM.district))}>
              {n.text}
            </button>
          ))}
          {ui.trouble && (
            <p className="trouble">{ui.trouble === 'host-away' ? 'Waiting for the host’s phone.' : 'Connection lost. Looking for the others.'}</p>
          )}
        </div>
      </div>

      <div className="bottom" ref={bottom}>
        <div className="above">
          <div className="corner">
            {!sheet && <Minimap city={city} view={view} stage={stage} targets={step.sites} />}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap contributors
            </a>
          </div>
          <div className="corner right">
            {undo && !sheet && !mode && (
              <button
                type="button"
                className="round labelled"
                onClick={() => {
                  session.send({ t: 'stop', team: undo.team });
                  playSound('tap');
                  setUndo(null);
                }}
              >
                <Icon name="undo" size={20} />
                Undo
              </button>
            )}
            {!sheet && !out && view.intel.length > 0 && <button type="button" className="round" aria-label="Rivals and their missions" onClick={() => { setMode(null); setSheet('rivals'); }}>
              <Icon name="eye" />
            </button>}
            {!sheet && <button type="button" className="round" aria-label="Zoom to the whole city and back" onClick={() => stage.current?.toggleZoom()}>
              <Icon name="layers" />
            </button>}
          </div>
        </div>

        {advice && begun && !sheet && !mode && !chosen && !staff && !out && !view.over && <Coach advice={advice} onShow={show} onDo={doIt} onHide={() => setAdvised(false)} />}

        {sheet === 'mission' && <MissionSheet view={view} city={city} step={step} first={!begun} send={send} onShow={(s) => { lookAt(s); setBegun(true); setSheet(null); }} onClose={close} advised={advised} onAdvice={() => { setAdvised(!advised); setSheet(null); }} />}
        {sheet === 'rivals' && <RivalsSheet view={view} city={city} send={send} onClose={close} onShow={(s) => { setSheet(null); lookAt(s); setPoint({ x: city.sites[s].x, y: city.sites[s].y, team: -1, until: performance.now() + 7000 }); }} />}
        {sheet === 'build' && <BuildSheet view={view} city={city} tab={tab} onTab={setTab} onFacility={chooseFor} send={send} onClose={close} onKind={(kind) => { setMode({ t: 'link', kind, from: -1, to: -1 }); setSheet(null); setTeam(-1); setWorker(-1); }} />}
        {sheet === 'site' && site >= 0 && (
          <SiteSheet key={site} view={view} city={city} site={site} step={step} send={(c) => { send(c); if (c.t === 'go') { setTeam(c.team); close(); } }} onClose={close} onDepot={() => { setMode({ t: 'depot', site }); setSheet(null); }} />
        )}
        {sheet === 'menu' && (
          <MenuSheet solo={ui.solo} isHost={ui.isHost} muted={muted} onMuted={onMuted} onHelp={() => setSheet('help')} onEnd={ui.solo ? onLeave : session.toLobby} onLeave={onLeave} onClose={() => setSheet(begun ? null : 'mission')} />
        )}
        {sheet === 'help' && (
          <section className="sheet" aria-label="How to play">
            <header>
              <div>
                <h2>How to play.</h2>
                <p>{HELP.length} things to know.</p>
              </div>
              <button type="button" className="close" aria-label="Close" onClick={() => setSheet(begun ? null : 'mission')}>
                <Icon name="close" />
              </button>
            </header>
            <HelpList words={city.words} />
          </section>
        )}

        {mode && !sheet && (
          <section className="panel" aria-label="What to do">
            <p className="panel-title">
              {mode.t === 'move' && 'Tap a destination on the map'}
              {mode.t === 'collect' && 'Collect from one site'}
              {mode.t === 'ride' && 'Choose a vehicle'}
              {mode.t === 'load' && 'Choose a team to pick up'}
              {mode.t === 'link' && LINK[mode.kind].name}
              {mode.t === 'depot' && `Where should goods from ${thePlace(city, mode.site)} go?`}
              {mode.t === 'join' && 'Join which team?'}
              {mode.t === 'convert' && `${FACILITY[mode.facility].name}${mode.site >= 0 ? `: ${siteName(city, mode.site)}` : ''}`}
              {mode.t === 'cut' && (mode.bridge ? `Cut ${city.file.bridges[mode.bridge - 1]}? Nobody can cross until it is repaired.` : 'Cut this link?')}
              <small>
                {mode.t === 'move' && (chosen ? 'Tap a building to enter it, or a rival to pursue it.' : 'Tap a street or building to drive there.')}
                {mode.t === 'collect' && (sources.length ? 'Tap a ringed site. Auto lets the van serve other sites again.' : 'Take a bank, market, fuel station or metal works first.')}
                {(mode.t === 'ride' || mode.t === 'load') && (rides.length ? 'Pick below or on the map, then tap where to go.' : mode.t === 'ride' ? 'Build a van at headquarters or a truck at a garage.' : 'You need a team on foot.')}
                {mode.t === 'link' && (mode.from < 0 ? say(city.words, LINK[mode.kind].start) : mode.to < 0 ? say(city.words, LINK[mode.kind].end) : typeof preview === 'string' ? `${{ path: 'No way through there', length: `Too long: ${LINK[mode.kind].name.toLowerCase()}s have a limit`, busy: 'There is one already', place: mode.kind === 'track' ? 'Both ends must be buildings of yours' : mode.kind === 'pontoon' ? `It has to cross the ${city.words.water}` : 'Not there' }[preview as string] ?? 'Not there'}.` : preview ? `${Math.round(preview.link.length)} m, ${preview.metal} metal, about ${Math.round(preview.seconds)} s` : '')}
                {mode.t === 'depot' && 'Tap your headquarters or a depot.'}
                {mode.t === 'join' && 'Tap it below or on the map.'}
                {mode.t === 'convert' && (mode.site in view.sites && city.sites[mode.site].kind in view.goods ? `It will no longer give ${city.sites[mode.site].kind}. ` : '')}
                {mode.t === 'convert' && (mode.site >= 0 ? 'Or tap another building of yours.' : 'You have no building to spare. Send a team to take one first, for example a ringed one.')}
              </small>
            </p>
            {(mode.t === 'ride' || mode.t === 'load') && (
              <div className="rides">
                {rides.map((r) => (
                  <button type="button" className="tool" key={r.id} disabled={!r.order} onClick={() => board(r.id)}>
                    <Icon name={r.icon} /> <span>{r.name}<small>{r.detail}</small></span>
                  </button>
                ))}
              </div>
            )}
            <div className="tools">
              {mode.t === 'link' && preview && typeof preview === 'object' && (
                <button type="button" className="tool wide strong" disabled={view.goods.metal < preview.metal} onClick={() => { send({ t: 'link', kind: mode.kind, a: mode.from, b: mode.to }); setMode(null); }}>
                  <Icon name="build" />
                  Build it
                </button>
              )}
              {mode.t === 'link' && mode.from >= 0 && (
                <button type="button" className="tool" onClick={() => setMode({ ...mode, from: mode.to >= 0 ? mode.from : -1, to: -1 })}>
                  <Icon name="undo" />
                  Back
                </button>
              )}
              {mode.t === 'convert' && mode.site >= 0 && (
                <button type="button" className="tool wide strong" disabled={!canPay(view.goods, priceAt(city, mode.site, mode.facility))} onClick={() => { send({ t: 'convert', site: mode.site, facility: mode.facility }); setMode(null); }}>
                  <Icon name="build" />
                  Build here
                  <Cost cost={priceAt(city, mode.site, mode.facility)} have={view.goods} />
                </button>
              )}
              {mode.t === 'convert' && placesFor(view, city, mode.facility).length > 1 && (
                <button type="button" className="tool" onClick={() => { const all = placesFor(view, city, mode.facility); const next = all[(all.indexOf(mode.site) + 1) % all.length]; setMode({ ...mode, site: next }); lookAt(next); }}>
                  Next
                </button>
              )}
              {mode.t === 'cut' && (
                <button type="button" className="tool wide strong" onClick={() => { send({ t: 'cut', team: mode.team, bridge: mode.bridge, edge: mode.edge }); setMode(null); }}>
                  <Icon name="cut" />
                  Cut it
                </button>
              )}
              <button type="button" className="tool" onClick={() => setMode(null)}>
                <Icon name="close" />
                Cancel
              </button>
            </div>
          </section>
        )}
        {!sheet && !mode && chosen && own && (
          <TeamPanel key={chosen.id} team={chosen} own={own} canSplit={mine.length < TEAM_LIMIT} others={mine.length - 1} words={city.words}
            metro={lines.rideOf(view, chosen.id)?.map((s) => city.sites[s].name)} van={vehicle && workerName(view, vehicle)} send={send} onJoin={() => setMode({ t: 'join', team })}
            onMove={() => setMode({ t: 'move' })} onClose={() => select(undefined)}
            onTransport={() => setMode({ t: chosen.kinds.includes('truck') ? 'load' : 'ride' })} />
        )}

        {!sheet && !mode && staff && ownStaff && (
          <WorkerPanel view={view} city={city} worker={staff} own={ownStaff} send={send} onClose={() => select(undefined)}
            onMove={() => setMode({ t: 'move' })} onLoad={() => setMode({ t: 'load' })} onCollect={() => setMode({ t: 'collect' })}
            onBuild={() => { setTab('buildings'); setSheet('build'); }} />
        )}

        {!out && !view.over && <TeamBar view={view} selected={staff ? worker : team} hint={point?.team ?? -1} onTeam={barTeam} onWorker={barWorker} building={sheet === 'build' || mode?.t === 'link'} onBuild={() => { setMode(null); setSheet(sheet === 'build' ? null : 'build'); }} />}
      </div>

      {showResults && !hidden && (
        <Results view={view} isHost={ui.isHost} onAgain={() => (ui.solo ? session.start() : session.toLobby())} onLook={() => setHidden(true)} onLeave={onLeave} />
      )}
      {showResults && hidden && (
        <button type="button" className="btn btn-primary back" onClick={() => setHidden(false)}>
          Back to the results
        </button>
      )}
    </main>
  );
}
