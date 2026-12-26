import type { Command } from '../sim/types.ts';
import { createLink, type Link } from './link.ts';
import { unpackText } from './pack.ts';
import { applyChanges, applyMoves, cleanName, VERSION, type GuestMessage, type HostMessage, type Moves } from './protocol.ts';
import { createId, type Room } from './room.ts';
import { SessionBase, type GoneReason, type Handover, type Session } from './session.ts';
import { hostAddress, openSignaling, type Signal, type Signaling } from './signaling.ts';
import type { Checkpoint } from './table.ts';

const RESEND_OFFER_MS = 2500;
/** Nobody answered at all by now: there is no game behind this link. */
const NO_HOST_MS = 25_000;
/** In a match it takes longer to give up, because another phone may be taking over. */
const LOST_MS = 60_000;
/** The host answered, but the two phones still cannot reach each other. */
const BLOCKED_MS = 15_000;
const QUIET_MS = 2500;
const HOST_SILENCE_MS = 6000;
/** How long the host may be gone before the phone with the copy goes on without it. */
const TAKE_OVER_MS = 15_000;

interface Options {
  room: Room;
  id: string;
  name: string;
  /** Which host in a row to look for; every takeover counts one up. */
  epoch?: number;
  /** Called on the phone that has to go on hosting. */
  onTakeOver: (handover: Handover) => void;
  /** Called instead of giving up; for a former host that found nobody in its place. */
  onNobody?: () => void;
}

/** A phone that opened an invite link: it shows what the host sends and sends orders back. */
export class GuestSession extends SessionBase implements Session {
  private readonly name: string;
  private readonly signaling: Signaling;
  private readonly timers: number[] = [];
  private readonly onTakeOver: Options['onTakeOver'];
  private readonly onNobody: Options['onNobody'];
  private link: Link | null = null;
  private attempt = '';
  private offer: string | null = null;
  private epoch: number;
  private known: boolean;
  private triedSince = performance.now();
  private answeredAt = 0;
  private asked = 0;
  private joined = false;
  private heardAt = performance.now();
  /** When the match last moved; survives failed attempts to reconnect. */
  private aliveAt = performance.now();
  private checkedAt = performance.now();
  private copy: string | null = null;
  private moves: Moves | null = null;

  constructor({ room, id, name, epoch, onTakeOver, onNobody }: Options) {
    super({
      stage: 'connecting', isHost: false, solo: false, guided: false, me: id, code: room.code, players: [],
      settings: { seats: 4, level: 'normal', place: 'budapest' }, playing: false, free: [], trouble: null, gone: null,
    });
    this.name = cleanName(name);
    this.epoch = epoch ?? 0;
    this.known = epoch !== undefined;
    this.onTakeOver = onTakeOver;
    this.onNobody = onNobody;
    this.signaling = openSignaling(room, id, this.onSignal);
    this.timers.push(
      window.setInterval(this.check, 500),
      window.setInterval(() => this.sendOffer(), RESEND_OFFER_MS),
      window.setInterval(() => this.say({ t: 'ping' }), 2000),
    );
    window.addEventListener('pagehide', this.leave);
    void this.dial();
  }

  // ---- connection

  /** Start a fresh connection attempt; the previous one, if any, is over. */
  private async dial(): Promise<void> {
    const attempt = createId();
    this.attempt = attempt;
    this.offer = null;
    this.answeredAt = 0;
    const old = this.link;
    const link = createLink({
      onOpen: () => {
        if (this.link !== link) return;
        this.heardAt = performance.now();
        this.say({ t: 'hello', version: VERSION, name: this.name });
      },
      onMessage: (message) => {
        if (this.link === link) this.onMessage(message as HostMessage);
      },
      onClose: () => {
        if (this.link === link && this.ui.stage !== 'gone') this.reconnect();
      },
    });
    this.link = link;
    old?.close();
    const sdp = await link.offer();
    if (this.attempt !== attempt) return;
    this.offer = sdp;
    // The relay sockets may still be opening on the first try; the resend timer covers that.
    this.sendOffer();
  }

  private sendOffer(): void {
    if (!this.offer || this.answeredAt > 0) return;
    // Hosting may have moved since the invite was made or the connection was lost; ask around.
    const epochs = this.known ? [this.epoch, this.epoch + 1] : [0, 1 + (this.asked++ % 3)];
    for (const epoch of epochs) {
      void this.signaling.send({ kind: 'offer', from: this.ui.me, to: hostAddress(epoch), attempt: this.attempt, sdp: this.offer });
    }
  }

  private onSignal = (signal: Signal): void => {
    if (signal.attempt !== this.attempt || this.answeredAt > 0) return;
    if (signal.kind === 'full') return this.end('full');
    if (signal.kind !== 'answer') return;
    this.answeredAt = performance.now();
    this.link?.accept(signal.sdp).catch(() => this.link?.close());
  };

  private reconnect(): void {
    if (this.joined) {
      this.joined = false;
      this.triedSince = performance.now();
      this.update({ trouble: 'reconnecting' });
    }
    // A short pause, so a connection that fails at once does not spin.
    window.setTimeout(() => {
      if (this.ui.stage !== 'gone') void this.dial();
    }, 400);
  }

  private check = (): void => {
    const now = performance.now();
    // This phone was asleep: what looks like silence was us not listening.
    if (now - this.checkedAt > 3000) {
      this.heardAt = now;
      this.aliveAt = now;
      this.triedSince = Math.max(this.triedSince, now - 5000);
    }
    this.checkedAt = now;
    if (this.ui.stage === 'gone') return;
    if (this.copy && this.ui.stage === 'match' && !this.view?.over && now - this.aliveAt > TAKE_OVER_MS) {
      this.takeOver();
      return;
    }
    if (this.joined) {
      const quiet = now - this.heardAt;
      if (quiet > HOST_SILENCE_MS) this.link?.close();
      else if (quiet > QUIET_MS && !this.ui.trouble) this.update({ trouble: 'host-away' });
      return;
    }
    if (this.answeredAt > 0 && now - this.answeredAt > BLOCKED_MS) {
      if (this.ui.stage !== 'match') return this.end('blocked');
      this.link?.close();
    }
    if (this.answeredAt === 0 && now - this.triedSince > (this.ui.stage === 'match' ? LOST_MS : NO_HOST_MS)) {
      if (this.onNobody) {
        this.shutDown();
        this.onNobody();
      } else this.end(this.ui.trouble === 'reconnecting' ? 'lost' : 'no-host');
    }
  };

  private takeOver(): void {
    const data = this.copy!;
    this.copy = null;
    this.shutDown();
    void unpackText<Checkpoint>(data).then((copy) => this.onTakeOver({ copy, epoch: this.epoch + 1 }));
  }

  private end(reason: GoneReason): void {
    this.update({ stage: 'gone', gone: reason, trouble: null });
    this.shutDown();
  }

  private shutDown(): void {
    for (const t of this.timers) clearInterval(t);
    window.removeEventListener('pagehide', this.leave);
    this.signaling.close();
    const { link } = this;
    this.link = null;
    window.setTimeout(() => link?.close(), 200);
  }

  private say(message: GuestMessage): void {
    this.link?.send(message);
  }

  leave = (): void => {
    this.say({ t: 'bye' });
    if (this.ui.stage !== 'gone') this.end('lost');
  };

  send = (c: Command): void => this.say({ t: 'c', c });

  takeSeat = (seat: number): void => this.say({ t: 'seat', seat });

  pause = (): void => undefined;
  start = (): void => undefined;
  toLobby = (): void => undefined;
  setSettings = (): void => undefined;

  // ---- messages in

  private onMessage(message: HostMessage): void {
    if (typeof message !== 'object' || message === null) return;
    this.heardAt = performance.now();
    this.aliveAt = this.heardAt;
    if (this.ui.trouble === 'host-away') this.update({ trouble: null });
    switch (message.t) {
      case 'lobby': {
        const { players, settings, playing, free, epoch } = message;
        this.joined = true;
        this.epoch = epoch;
        this.known = true;
        // The host leads: outside a match everyone is in the lobby.
        const back = this.ui.stage === 'connecting' || !playing;
        if (!playing) {
          this.copy = null;
          this.moves = null;
          this.show(null);
        }
        this.update({ players, settings, playing, free, trouble: null, ...(back ? { stage: 'lobby' as const } : {}) });
        return;
      }
      case 'v': {
        const view = applyChanges(this.view, message);
        if (!view) {
          this.say({ t: 'all' });
          return;
        }
        // Positions may have overtaken the first full state.
        this.show(this.moves && message.all ? applyMoves(view, this.moves) : view);
        if (this.ui.stage !== 'match') this.update({ stage: 'match' });
        return;
      }
      case 'm':
        if (this.moves && message.k < this.moves.k && this.moves.k - message.k < 600) return;
        this.moves = message;
        if (this.view) this.show(applyMoves(this.view, message));
        return;
      case 'events':
        this.happen(message.events);
        return;
      case 'copy':
        this.copy = message.data;
        return;
      case 'refuse':
        this.end(message.reason);
        return;
      case 'bye':
        // The host chose to go. The match need not end with them.
        if (this.copy && this.ui.stage === 'match' && !this.view?.over) this.takeOver();
        else if (this.ui.stage !== 'match' || this.view?.over) this.end('host-left');
        else this.link?.close();
        return;
      case 'pong':
    }
  }
}
