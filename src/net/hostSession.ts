import type { PlaceId } from '../data/places.ts';
import type { City } from '../sim/city.ts';
import type { Command, GameEvent } from '../sim/types.ts';
import { startClock } from './clock.ts';
import { createLink, type Link } from './link.ts';
import { pack } from './pack.ts';
import { cleanName, Differ, packMoves, VERSION, type GuestMessage, type HostMessage, type LobbyPlayer, type Settings } from './protocol.ts';
import type { Room } from './room.ts';
import { SessionBase, type Handover, type Session } from './session.ts';
import { hostAddress, openSignaling, type Signal, type Signaling } from './signaling.ts';
import { Table, type Checkpoint } from './table.ts';

export const MAX_PLAYERS = 4;
const BEAT_MS = 50;
const VIEW_MS = 200;
const COPY_MS = 10_000;
const GUEST_SILENCE_MS = 7000;
/** A connection that is still being made gets longer. */
const CONNECTING_MS = 20_000;
const RESEND_ANSWER_MS = 1500;
/** After sleeping this long, somebody else may have taken over. */
const REPLACED_MS = 13_000;
const COMMANDS_PER_SECOND = 20;

interface Guest {
  id: string;
  name: string;
  /** Said hello on a live connection. */
  online: boolean;
  since: number;
  link: Link;
  attempt: string;
  answer: string | null;
  answeredAt: number;
  heardAt: number;
  differ: Differ;
  allowance: number;
}

interface Options {
  cityOf: (id: PlaceId) => City;
  /** Null when playing alone. */
  room: Room | null;
  id: string;
  name: string;
  guided?: boolean;
  /** Carry on with a match another phone was hosting. */
  handover?: Handover;
  settings?: Settings;
  onReplaced?: (epoch: number) => void;
}

/** The phone that runs the match; everyone else sends it their orders. Also used for playing alone. */
export class HostSession extends SessionBase implements Session {
  private readonly cityOf: (id: PlaceId) => City;
  private readonly me: LobbyPlayer;
  private readonly guests = new Map<string, Guest>();
  private readonly signaling: Signaling | null;
  private readonly address: string;
  private readonly epoch: number;
  private readonly onReplaced: ((epoch: number) => void) | undefined;
  private readonly stopClock: () => void;
  private table: Table | null = null;
  private lastBeat = performance.now();
  private sinceView = 0;
  private sinceCopy = 0;
  private sinceCheck = 0;
  private paused = false;
  private copying = false;

  constructor({ cityOf, room, id, name, guided = false, handover, settings, onReplaced }: Options) {
    const me: LobbyPlayer = { id, name: cleanName(name), host: true, online: true };
    super({
      stage: 'lobby', isHost: true, solo: room === null, guided, me: id, code: room?.code ?? '', players: [me],
      settings: settings ?? { seats: guided ? 2 : 4, level: 'normal', place: 'budapest' }, playing: false, free: [], trouble: null, gone: null,
    });
    this.cityOf = cityOf;
    this.me = me;
    this.epoch = handover?.epoch ?? 0;
    this.address = hostAddress(this.epoch);
    this.onReplaced = onReplaced;
    this.signaling = room ? openSignaling(room, this.address, (s) => void this.onSignal(s)) : null;
    this.stopClock = startClock(BEAT_MS, this.beat);
    window.addEventListener('pagehide', this.leave);
    if (handover?.copy) {
      this.table = Table.restore(cityOf(this.ui.settings.place), handover.copy);
      // Everybody else has to find this phone first.
      for (const c of this.table.chairs) if (c.person && c.person !== id) this.table.setAway(c.person, true);
      this.table.setAway(id, false);
      this.update({ stage: 'match' });
      this.showOwn();
    }
  }

  // ---- connections

  private async onSignal(signal: Signal): Promise<void> {
    if (signal.kind !== 'offer') return;
    const known = this.guests.get(signal.from);
    if (known?.attempt === signal.attempt) {
      // The same offer over another relay, or again because our answer got lost.
      const now = performance.now();
      if (known.answer && now - known.answeredAt > RESEND_ANSWER_MS) {
        known.answeredAt = now;
        void this.reply(signal, 'answer', known.answer);
      }
      return;
    }
    const seated = this.table && this.ui.stage === 'match' ? this.table.seatOf(signal.from) >= 0 : false;
    // During a match, whoever has dropped out leaves room for coming back with a new page.
    const others = [...this.guests.values()].filter((g) => g.online || this.ui.stage !== 'match');
    if (!known && !seated && others.length + 1 >= MAX_PLAYERS) {
      void this.reply(signal, 'full', '');
      return;
    }
    const link = createLink({
      onOpen: () => undefined,
      onMessage: (message) => this.onMessage(guest, link, message as GuestMessage),
      onClose: () => this.onClosed(guest, link),
    });
    const now = performance.now();
    const guest: Guest = known ?? {
      id: signal.from, name: '', online: false, since: now, link, attempt: signal.attempt, answer: null, answeredAt: 0, heardAt: now,
      differ: new Differ(), allowance: COMMANDS_PER_SECOND,
    };
    const old = guest.link;
    Object.assign(guest, { link, attempt: signal.attempt, answer: null, heardAt: now });
    this.guests.set(guest.id, guest);
    if (old !== link) old.close();
    try {
      const answer = await link.accept(signal.sdp);
      if (guest.attempt !== signal.attempt || answer === null) return;
      guest.answer = answer;
      guest.answeredAt = performance.now();
      void this.reply(signal, 'answer', answer);
    } catch {
      link.close();
    }
  }

  private reply(to: Signal, kind: Signal['kind'], sdp: string): Promise<void> {
    return this.signaling!.send({ kind, from: this.address, to: to.from, attempt: to.attempt, sdp });
  }

  private onMessage(guest: Guest, link: Link, message: GuestMessage): void {
    if (guest.link !== link || typeof message !== 'object' || message === null) return;
    guest.heardAt = performance.now();
    switch (message.t) {
      case 'hello':
        if (message.version !== VERSION) {
          guest.link.send({ t: 'refuse', reason: 'version' } satisfies HostMessage);
          return;
        }
        this.welcome(guest, cleanName(message.name));
        return;
      case 'c':
        if (!guest.online || !this.table || guest.allowance < 1) return;
        guest.allowance--;
        this.table.command(this.table.seatOf(guest.id), message.c);
        return;
      case 'seat': {
        const before = guest.online && this.table ? this.table.claim(message.seat, guest.id) : null;
        if (before === null) return;
        const old = this.guests.get(before);
        this.guests.delete(before);
        old?.link.close();
        guest.differ.reset();
        this.shareLobby();
        return;
      }
      case 'all':
        guest.differ.reset();
        return;
      case 'ping':
        guest.link.send({ t: 'pong' } satisfies HostMessage);
        return;
      case 'bye':
        this.drop(guest);
    }
  }

  private welcome(guest: Guest, name: string): void {
    guest.name = name;
    guest.online = true;
    guest.since = performance.now();
    guest.differ.reset();
    this.table?.setAway(guest.id, false);
    this.shareLobby();
  }

  private onClosed(guest: Guest, link: Link): void {
    if (guest.link !== link || this.guests.get(guest.id) !== guest) return;
    guest.online = false;
    this.table?.setAway(guest.id, true);
    // During a match their seat is kept.
    if (this.ui.stage !== 'match') this.guests.delete(guest.id);
    this.shareLobby();
  }

  private drop(guest: Guest): void {
    this.guests.delete(guest.id);
    guest.online = false;
    this.table?.setAway(guest.id, true);
    guest.link.close();
    this.shareLobby();
  }

  private checkGuests(now: number): void {
    for (const guest of this.guests.values()) {
      if (now - guest.heardAt < (guest.online ? GUEST_SILENCE_MS : CONNECTING_MS)) continue;
      // Closing a connection reports back through `onClosed`.
      if (guest.online) guest.link.close();
      else if (!guest.name) {
        this.guests.delete(guest.id);
        guest.link.close();
      }
    }
  }

  private broadcast(message: HostMessage): void {
    for (const guest of this.guests.values()) if (guest.online) guest.link.send(message);
  }

  private shareLobby(): void {
    const others = [...this.guests.values()].filter((g) => g.name);
    const players: LobbyPlayer[] = [this.me, ...others.map(({ id, name, online }) => ({ id, name, online, host: false }))];
    this.update({ players });
    this.broadcast({ t: 'lobby', players, settings: this.ui.settings, playing: this.ui.stage === 'match', free: this.table?.free() ?? [], epoch: this.epoch });
  }

  // ---- time

  private beat = (): void => {
    const now = performance.now();
    const elapsed = now - this.lastBeat;
    this.lastBeat = now;
    if (elapsed > 3000) {
      // This phone was asleep, so nobody could be heard and nobody is late yet.
      for (const guest of this.guests.values()) guest.heardAt = now;
      if (elapsed > REPLACED_MS && this.ui.stage === 'match' && this.guests.size > 0) {
        this.onReplaced?.(this.epoch + 1);
        return;
      }
    }
    this.sinceCheck += elapsed;
    if (this.sinceCheck > 1000) {
      this.sinceCheck = 0;
      this.checkGuests(now);
      for (const guest of this.guests.values()) guest.allowance = COMMANDS_PER_SECOND;
    }
    const { table } = this;
    if (!table || this.ui.stage !== 'match') return;
    if (!this.paused && !(this.ui.solo && document.hidden)) table.advance(Math.min(250, elapsed) / 1000);
    this.sinceView += elapsed;
    this.sinceCopy += elapsed;
    const events = table.takeEvents();
    if (events.length > 0) this.spread(events);
    if (this.sinceView >= VIEW_MS) {
      this.sinceView = Math.min(this.sinceView - VIEW_MS, VIEW_MS);
      this.showOwn();
      for (const guest of this.guests.values()) {
        const seat = table.seatOf(guest.id);
        if (!guest.online || seat < 0) continue;
        const view = table.view(seat);
        const changes = guest.differ.changes(view);
        if (changes) guest.link.send(changes);
        guest.link.sendFast(packMoves(view));
      }
    }
    if (this.sinceCopy >= COPY_MS && !this.copying && !table.sim.world.over) {
      this.sinceCopy = 0;
      void this.sendCopy();
    }
  };

  /** The guest who has been here longest keeps a copy, in case this phone goes away. */
  private async sendCopy(): Promise<void> {
    const [deputy] = [...this.guests.values()].filter((g) => g.online && this.table!.seatOf(g.id) >= 0).sort((a, b) => a.since - b.since);
    if (!deputy) return;
    this.copying = true;
    try {
      const data = await pack(this.table!.checkpoint());
      if (deputy.online) deputy.link.send({ t: 'copy', data } satisfies HostMessage);
    } finally {
      this.copying = false;
    }
  }

  private spread(events: GameEvent[]): void {
    const { table } = this;
    const own = table!.seatOf(this.me.id);
    this.happen(events.filter((e) => e.to === own));
    for (const guest of this.guests.values()) {
      const seat = table!.seatOf(guest.id);
      const theirs = events.filter((e) => e.to === seat);
      if (guest.online && seat >= 0 && theirs.length > 0) guest.link.send({ t: 'events', events: theirs } satisfies HostMessage);
    }
  }

  private showOwn(): void {
    this.show(this.table!.view(this.table!.seatOf(this.me.id)));
  }

  // ---- what the host's own screen can do

  send = (c: Command): void => {
    const { table } = this;
    if (!table) return;
    table.command(table.seatOf(this.me.id), c);
    // Show the effect at once instead of at the next beat.
    this.showOwn();
  };

  pause = (paused: boolean): void => {
    this.paused = paused && this.ui.solo;
  };

  setSettings = (settings: Partial<Settings>): void => {
    this.update({ settings: { ...this.ui.settings, ...settings } });
    this.shareLobby();
  };

  start = (): void => {
    for (const guest of [...this.guests.values()]) if (guest.name && !guest.online) this.guests.delete(guest.id);
    const people = [this.me, ...[...this.guests.values()].filter((g) => g.online)].map(({ id, name }) => ({ id, name }));
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { seats, level, place } = this.ui.settings;
    this.table = Table.open(this.cityOf(place), people, Math.max(seats, people.length), level, seed, this.ui.guided);
    for (const guest of this.guests.values()) guest.differ.reset();
    this.paused = false;
    this.sinceCopy = COPY_MS;
    this.lastBeat = performance.now();
    this.showOwn();
    this.update({ stage: 'match' });
    this.shareLobby();
  };

  takeSeat = (): void => undefined;

  toLobby = (): void => {
    this.table = null;
    this.update({ stage: 'lobby' });
    this.show(null);
    this.shareLobby();
  };

  /** The match as it stands here, for when nobody has taken over after all. */
  handover(): Checkpoint | null {
    return this.table?.checkpoint() ?? null;
  }

  /** Stop without telling anybody: somebody else is hosting by now. */
  close(): void {
    this.stopClock();
    window.removeEventListener('pagehide', this.leave);
    this.signaling?.close();
    for (const guest of this.guests.values()) guest.link.close();
    this.guests.clear();
  }

  leave = (): void => {
    this.broadcast({ t: 'bye' });
    // Give the goodbye a moment to get out.
    const guests = [...this.guests.values()];
    this.guests.clear();
    window.setTimeout(() => guests.forEach((g) => g.link.close()), 200);
    this.close();
  };
}
