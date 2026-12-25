import Icon from './Icon.tsx';

interface Props {
  solo: boolean;
  isHost: boolean;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  onHelp: () => void;
  onEnd: () => void;
  onLeave: () => void;
  onClose: () => void;
}

export default function MenuSheet({ solo, isHost, muted, onMuted, onHelp, onEnd, onLeave, onClose }: Props) {
  return (
    <section className="sheet menu-sheet" aria-label="Menu">
      <header>
        <div>
          <h2>{solo ? 'Paused.' : 'Menu.'}</h2>
          <p>{solo ? 'The city waits for you.' : 'The match goes on behind this.'}</p>
        </div>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <button type="button" className="tool wide" onClick={() => onMuted(!muted)}>
        <Icon name={muted ? 'mute' : 'sound'} />
        {muted ? 'Sound is off' : 'Sound is on'}
      </button>
      <button type="button" className="tool wide" onClick={onHelp}>
        <Icon name="help" />
        How to play
      </button>
      {isHost && (
        <button type="button" className="tool wide" onClick={onEnd}>
          <Icon name="stop" />
          {solo ? 'End this match' : 'End the match for everybody'}
        </button>
      )}
      {!solo && (
        <button type="button" className="tool wide" onClick={onLeave}>
          <Icon name="close" />
          Leave
        </button>
      )}
      <p className="hint">
        Map: © OpenStreetMap contributors. Hills: Copernicus data funded by the European Union (EU-DEM layers); GMTED2010 and SRTM courtesy of the U.S. Geological Survey.
      </p>
    </section>
  );
}
