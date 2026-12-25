import type { Advice } from '../lib/advice.ts';
import Icon from './Icon.tsx';

interface Props {
  advice: Advice;
  onShow: () => void;
  onDo: () => void;
  onHide: () => void;
}

/** One thing at a time, and the next one once it is done; it can point, and it can do it for you. */
export default function Coach({ advice, onShow, onDo, onHide }: Props) {
  return (
    <aside className="coach" aria-label="Advice">
      <Icon name={advice.icon} size={24} />
      <p role="status">{advice.text}</p>
      <button type="button" className="close" aria-label="Hide the advice" onClick={onHide}>
        <Icon name="close" size={20} />
      </button>
      {(advice.at || advice.act.length > 0) && (
        <div>
          {advice.at && (
            <button type="button" className="tool" onClick={onShow}>
              <Icon name="target" size={18} />
              Show me
            </button>
          )}
          {advice.act.length > 0 && (
            <button type="button" className="tool strong" onClick={onDo}>
              <Icon name="check" size={18} />
              Do it for me
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
