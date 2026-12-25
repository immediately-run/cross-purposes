import type { View } from '../sim/view.ts';
import { lessonOf } from '../data/lessons.ts';
import Icon from './Icon.tsx';

/** The guided first match: one thing at a time, and the next one once it is done. */
export default function Coach({ view, picked, opened, onSkip }: { view: View; picked: boolean; opened: boolean; onSkip: () => void }) {
  const lesson = lessonOf(view, picked, opened);
  if (!lesson) return null;
  return (
    <aside className="coach" role="status">
      <Icon name={lesson.icon} size={24} />
      <p>{lesson.text}</p>
      <button type="button" className="link" onClick={onSkip}>
        Skip
      </button>
    </aside>
  );
}
