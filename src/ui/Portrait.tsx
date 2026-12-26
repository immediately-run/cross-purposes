import { ICONS } from '../data/icons.ts';
import { colorOf } from '../render/palette.ts';
import type { Facility, SiteKind, UnitKind } from '../sim/types.ts';

type Subject = UnitKind | SiteKind | Facility | 'bus';

/** Cut-paper portraits. The same dusk skyline, key light and player colour tie the set together. */
export default function Portrait({ kind, owner }: { kind: Subject; owner: number }) {
  const ink = '#121222';
  const shade = '#383454';
  const light = '#ffdbac';
  const accent = colorOf(owner);
  const truck = kind === 'truck';
  const armour = kind === 'armour';
  const mask = kind === 'breachers';
  const agent = kind === 'agent';
  const chief = kind === 'head';
  const crew = kind === 'crew';
  const officer = kind === 'lieutenant';
  const helmet = crew || mask || kind === 'rifles';
  const classical = kind === 'money' || kind === 'gov' || kind === 'museum';
  const industrial = kind === 'metal' || kind === 'workshop' || kind === 'garage' || kind === 'depot';
  return (
    <svg className="portrait" viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="#534675" />
      <path d="M0 49 100 8v92H0" fill="#aa6091" />
      <circle cx="73" cy="36" r="26" fill="#ffc48c" />
      <path d="M0 56V36h7v-8l3-14 3 14v8h5v9h8l6 10h34v-9h7V36h4v11h7V34l5-13 5 13v6h6v60H0" fill={shade} />
      <path d="M0 68 100 53v47H0" fill={ink} />
      {truck || armour || kind === 'van' ? (
        <g>
          <path d="m0 85 80-9 20 9-64 8z" fill="#674866" />
          {truck && <path d="M6 62V29l5-5 41-6 22 5v41z" fill="#77648c" stroke={ink} strokeWidth="3" />}
          {truck && <path d="M7 30 55 23v6L7 36zm5 5h3v25h-3zm16-2h3v25h-3z" fill={shade} />}
          {armour && <path d="m22 49 6-20 27-4 12 4v5l31-5v6l-34 5v10" fill={shade} stroke={ink} strokeWidth="3" />}
          <path d={armour ? 'M5 71V53l39-15 32 4 17 20v17l-39 6z' : truck ? 'M6 69v-9l33-3V34l33-6 12 4 8 25v22l-35 5z' : 'M6 68V35l6-6 45-6 17 3 16 26 4 6v20l-38 6z'} fill={accent} stroke={ink} strokeWidth="3" />
          <path d="m7 68 48 10 39-5v8l-39 6L7 75zM56 56l-1 22L8 68V49z" fill={shade} />
          <path d={armour ? 'M52 44h22l7 10-24 2zm-6 1 4 10-22-3z' : 'M56 33 78 31 88 52 62 55zm-4 1 5 20-13-2V36z'} fill={ink} />
          <path d="m60 36 14-2-10 15zm-45 24 24 3v3l-24-3z" fill="#8884ae" />
          <path d="m63 59 29-3v14l-29 3z" fill={ink} />
          <path d="M69 62l15-1m-15 4 15-1m-15 4 15-1" stroke="#958098" strokeWidth="1.5" />
          <path d="M58 62h8v6h-8zm29-2h6v6h-6z" fill={light} />
          {(armour ? [16, 29, 46] : [16, 46]).map((x) => (
            <g key={x} transform={`translate(${x} ${70 + (x - 16) / 4})`}>
              <ellipse rx="8" ry="11" fill={ink} />
              <ellipse rx="4" ry="6" fill="#827591" />
              <ellipse rx="2" ry="3" fill={shade} />
            </g>
          ))}
        </g>
      ) : helmet || officer || chief || agent ? (
        <g>
          <path d="M0 100v-9l34-21 4-23 27 9-1 15 36 18v11" fill={ink} />
          <path d="m2 92 31-19 18 27H0zm67-18 27 14 4 12H76z" fill={shade} />
          <path d="M26 40 36 18l29 2 11 15-2 12 6 11-6 2-1 10-9 8-24-11-8-13-4 1-5-9z" fill="#b4655a" />
          <path d="m41 30 26-9 9 14-2 12 6 11-7 1-2 9-8 7-10-4 2-14-10-10z" fill={light} />
          <path d="m51 44 14 2-7 5-7-2zm17 3 6-4-1 6h-4zM57 64l15-2-4 3zm6-13 4 8-7-2z" fill={ink} />
          <path d="m38 52-6-10-4 5 4 6zM58 54l-9-3 3 10z" fill="#864656" />
          {chief && <path d="M31 62 17 50l5-5-8-8 5-2-4-15 9 2L22 9l15 5L52 5l-1 6 21 3 6 9-8 6-17-2-10 10-7 8-5-4z" fill="#ebe1d6" />}
          {chief && <path d="m19 27 32-10-25 16 15-4-9 10zM33 69l22 18-3 13-27-36zm34 8-7 10 4 13 12-29z" fill="#9184a7" />}
          {officer && <path d="M25 42 13 21l41-13 29 10-12 17 17 4-19 6-27-8z" fill={ink} />}
          {officer && <path d="m20 23 34-12 24 8-10 8-39 6zm33-3 5-3 4 4-4 6zM9 89l21-13 3 4-20 14z" fill={accent} />}
          {officer && <path d="m48 64 10-6 8 2 6 7-12-3z" fill={ink} />}
          {agent && <path d="M-1 43 23 32l5-20 15-4 22 5 8 17 26 4-29 6-37 5-4 23-12-6 2-19zM40 43h36l-3 11-9-1-3-7-3 8-12-1zM15 57l36 19 13 24H36zm57 21 17-17-8 39H66z" fill={ink} />}
          {agent && <path d="m23 32 48-7 2 5-51 7zm-8 25 36 19 1 5z" fill={accent} />}
          {helmet && <g>
            <path d="M17 47Q11 12 42 9 70 4 78 32l10 5-46 6-8 16-14-4z" fill={crew ? '#ffae42' : shade} stroke={ink} strokeWidth="3" />
            <path d="M22 33Q26 12 48 12l-8 8-3 10zm26-18 7-2 9 16-8 1z" fill={crew ? light : '#807799'} />
            <path d="m17 38 60-7 8 5-67 8z" fill={crew ? '#dc6128' : accent} />
            <path d="M30 46h9v16l12 12-8-1-13-10z" fill={ink} />
          </g>}
          {mask && <g>
            <path d="m37 42 41-4 4 26-11 17-21-4-11-15z" fill={ink} />
            <path d="m42 45 37-3-3 10-26 3z" fill="#ffb747" />
            <path d="m54 60 17-3 4 12-13 7z" fill={shade} />
          </g>}
          {!chief && !officer && !agent && <path d="m10 100 4-14 23-12 23 16 13-12 22 10 4 12z" fill={crew ? '#ee883f' : ink} />}
          <path d="m7 91 19-9 2 5-19 9zm75-7 14 6 2 6-18-8z" fill={accent} />
          {kind === 'rifles' && <path d="M0 66 8 64l5 8 14-4 4 6-10 5 33 21H26z" fill={ink} stroke="#827591" strokeWidth="2" />}
        </g>
      ) : (
        <g>
          {industrial && <path d="M14 51V19h10v30l8-5V10h8v34" fill={shade} stroke={ink} strokeWidth="2" />}
          {kind === 'gov' && <path d="M27 39Q27 18 49 14V3l3 11q19 6 19 25" fill={accent} stroke={ink} strokeWidth="3" />}
          {kind === 'hq' && <path d="M48 30V4l30 4-6 6 5 6-26-3v13" fill={accent} />}
          <path d="M8 87V47l42-23 41 23v40z" fill={shade} stroke={ink} strokeWidth="3" />
          <path d="M6 50 50 25l45 25H6z" fill={accent} />
          <path d="M9 53h81v29H9z" fill={ink} />
          {[15, 29, 65, 79].map((x) => <path key={x} d={`M${x} 55h6v${classical ? 25 : 8}h-6zM${x} 68h6v9h-6z`} fill={classical ? '#dcb6a1' : light} />)}
          <path d="M4 82h91v5H4zm-4 7h100v4H0zM40 81V63h20v18z" fill={shade} />
          <circle cx="50" cy="43" r="18" fill={ink} stroke={accent} strokeWidth="2" />
          <path d={ICONS[kind]} transform="translate(38 31)" stroke={light} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
