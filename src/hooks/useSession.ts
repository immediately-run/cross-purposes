import { useSyncExternalStore } from 'react';
import type { Session, SessionUi } from '../net/session.ts';
import type { View } from '../sim/view.ts';

export const useSessionUi = (session: Session): SessionUi => useSyncExternalStore(session.subscribe, session.getUi);
export const useView = (session: Session): View | null => useSyncExternalStore(session.onView, session.getView);
