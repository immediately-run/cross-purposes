import type { Command, GameEvent } from '../sim/types.ts';
import type { View } from '../sim/view.ts';
import type { FreeSeat, LobbyPlayer, Settings } from './protocol.ts';
import type { Checkpoint } from './table.ts';

export type Stage = 'connecting' | 'lobby' | 'match' | 'gone';

/** Why a session ended, for the screen that says so. */
export type GoneReason = 'no-host' | 'blocked' | 'lost' | 'host-left' | 'full' | 'version';

/** What the screens show. Replaced, never mutated, so React can compare it. */
export interface SessionUi {
  stage: Stage;
  isHost: boolean;
  /** Nobody else can join: just this phone and the bots. */
  solo: boolean;
  guided: boolean;
  me: string;
  code: string;
  players: LobbyPlayer[];
  settings: Settings;
  /** The host has a match running that this phone is not in yet. */
  playing: boolean;
  /** Seats in that match to come back to. */
  free: FreeSeat[];
  trouble: 'reconnecting' | 'host-away' | null;
  gone: GoneReason | null;
}

/** A game as one phone sees it. The host and the guests implement it differently. */
export interface Session {
  subscribe: (listener: () => void) => () => void;
  getUi: () => SessionUi;
  /** The match as this player sees it, replaced several times a second. */
  getView: () => View | null;
  onView: (listener: () => void) => () => void;
  onEvents: (listener: (events: GameEvent[]) => void) => () => void;
  send: (command: Command) => void;
  leave: () => void;
  /** Stops the clock while a player alone looks at a menu. */
  pause: (paused: boolean) => void;
  /** Host only; guests' calls do nothing. */
  start: () => void;
  toLobby: () => void;
  setSettings: (settings: Partial<Settings>) => void;
  /** Guests only: sit down in a free seat of the running match. */
  takeSeat: (seat: number) => void;
}

/** Handed from one kind of session to the other when hosting moves. */
export interface Handover {
  /** To host: from this copy. To guest: null, join whoever hosts now. */
  copy: Checkpoint | null;
  epoch: number;
}

/** Listeners and state that do not depend on who hosts. */
export class SessionBase {
  protected ui: SessionUi;
  protected view: View | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly viewers = new Set<() => void>();
  private readonly hearers = new Set<(events: GameEvent[]) => void>();

  constructor(ui: SessionUi) {
    this.ui = ui;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getUi = (): SessionUi => this.ui;

  getView = (): View | null => this.view;

  onView = (listener: () => void): (() => void) => {
    this.viewers.add(listener);
    return () => this.viewers.delete(listener);
  };

  onEvents = (listener: (events: GameEvent[]) => void): (() => void) => {
    this.hearers.add(listener);
    return () => this.hearers.delete(listener);
  };

  protected update(patch: Partial<SessionUi>): void {
    this.ui = { ...this.ui, ...patch };
    for (const l of this.listeners) l();
  }

  protected show(view: View | null): void {
    this.view = view;
    for (const l of this.viewers) l();
  }

  protected happen(events: GameEvent[]): void {
    if (events.length > 0) for (const l of this.hearers) l(events);
  }
}
