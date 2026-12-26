import { say } from '../data/places.ts';
import { MISSION, siteName, type Step } from '../lib/describe.ts';
import type { City } from '../sim/city.ts';
import type { Command } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import Icon from './Icon.tsx';

interface Props {
  view: View;
  city: City;
  step: Step;
  first: boolean;
  send: (c: Command) => void;
  onShow: (site: number) => void;
  onClose: () => void;
  /** Switches the advice on or off. */
  advised: boolean;
  onAdvice: () => void;
}

export default function MissionSheet({ view, city, step, first, send, onShow, onClose, advised, onAdvice }: Props) {
  const m = view.mission;
  const { name, brief, steps } = MISSION[m.kind];
  return (
    <section className="sheet mission" aria-label="Your mission">
      <header>
        <Icon name={m.kind} size={34} />
        <div>
          <h2>{name}.</h2>
          <p>{say(city.words, brief)}</p>
        </div>
        {!first && (
          <button type="button" className="close" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        )}
      </header>
      <ol className="steps">
        {steps.map((text, i) => (
          <li key={text} className={i < m.stage ? 'done' : i === m.stage ? 'now' : ''}>
            {i < m.stage ? <Icon name="check" size={18} /> : <b>{i + 1}</b>}
            {say(city.words, text)}
          </li>
        ))}
      </ol>
      <p className="notice-line">{step.text}.</p>
      {step.supply && (
        <button type="button" className="btn btn-primary" onClick={() => send({ t: 'route', ...step.supply! })}>
          Start the supply run
        </button>
      )}
      <div className="places">
        {(step.sites.length > 0 ? step.sites : m.sites).map((s) => (
          <button key={s} type="button" className="tool wide" onClick={() => onShow(s)}>
            <Icon name="target" size={18} />
            {siteName(city, s)}
          </button>
        ))}
      </div>
      {!first && (
        <button type="button" className="tool wide" onClick={onAdvice}>
          <Icon name="help" size={18} />
          {advised ? 'Hide the advice' : 'Show me how, step by step'}
        </button>
      )}
      <p className="hint">
        Only you know this mission. In its last step everybody is told where. The first to finish wins; lose your Head and you are out.
      </p>
      {first && (
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Begin
        </button>
      )}
    </section>
  );
}
