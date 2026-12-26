import { advise } from '../lib/advice.ts';
import { say } from '../data/places.ts';
import { FOIL, MISSION, siteName } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import type { Command } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Badge from './Badge.tsx';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  send: (c: Command) => void;
  onShow: (site: number) => void;
  onClose: () => void;
}

/** What you have found out about the others, how to find out more, and what to do about it. */
export default function RivalsSheet({ view, city, send, onShow, onClose }: Props) {
  return (
    <section className="sheet" aria-label="Rivals">
      <header>
        <div>
          <h2>Rivals.</h2>
          <p>Orders come from the Head. Get an agent close to a rival’s Head, or hold a telecom site near it, and you learn their mission bit by bit.</p>
        </div>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      {view.intel.map((i) => {
        const next = i.level < 3 ? advise(view, city, i.player) : null;
        const home = view.sites.findIndex((s) => s.owner === i.player && s.facility === 'hq');
        return (
          <article className="dossier" key={i.player}>
            <h3>
              <Badge owner={i.player} icon={i.kind ?? 'head'} />
              <b>{view.players[i.player].name}</b>
              {home >= 0 && (
                <button type="button" className="link" onClick={() => onShow(home)}>
                  Headquarters
                </button>
              )}
            </h3>
            <div className="levels" role="img" aria-label={`${i.level} of 3 found out`}>
              {['What', 'Where', 'How far'].map((name, n) => (
                <span key={name} className={i.level > n ? 'known' : ''}>
                  {name}
                  <i style={{ width: `${i.level > n ? 100 : i.level === n ? i.part * 100 : 0}%` }} />
                </span>
              ))}
            </div>
            {i.kind && (
              <p>
                <b>{MISSION[i.kind].name}.</b> {i.level === 3 && `${Math.round(i.progress * 100)}% done: ${say(city.words, MISSION[i.kind].steps[i.stage]).toLowerCase()}. `}
                {say(city.words, FOIL[i.kind])}
              </p>
            )}
            {i.sites.length > 0 && (
              <div className="places">
                {i.sites.map((s) => (
                  <button key={s} type="button" className="tool wide" onClick={() => onShow(s)}>
                    <Icon name="target" size={18} />
                    {siteName(city, s)}
                  </button>
                ))}
              </div>
            )}
            {next && <p className="hint">{next.text}</p>}
            {next && next.act.length > 0 && (
              <button type="button" className="tool strong" onClick={() => next.act.forEach(send)}>
                <Icon name="agent" size={18} />
                Do it for me
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}
