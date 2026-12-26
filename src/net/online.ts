// A session that survives its host. The screens hold on to this one object while the phone behind it
// changes from guest to host, or back, underneath.
import type { PlaceId } from '../data/places.ts';
import type { City } from '../sim/city.ts';
import { GuestSession } from './guestSession.ts';
import { HostSession } from './hostSession.ts';
import type { Settings } from './protocol.ts';
import type { Room } from './room.ts';
import { SessionBase, type Handover, type Session } from './session.ts';

export class OnlineSession extends SessionBase implements Session {
  private inner: HostSession | GuestSession;
  private detach: Array<() => void> = [];
  private readonly cityOf: (id: PlaceId) => City;
  private readonly room: Room;
  private readonly id: string;
  private readonly name: string;

  constructor(cityOf: (id: PlaceId) => City, room: Room, id: string, name: string, as: 'host' | 'guest') {
    super({
      stage: 'connecting', isHost: as === 'host', solo: false, guided: false, me: id, code: room.code, players: [],
      settings: { seats: 4, level: 'normal', place: 'budapest' }, playing: false, free: [], trouble: null, gone: null,
    });
    this.cityOf = cityOf;
    this.room = room;
    this.id = id;
    this.name = name;
    this.inner = as === 'host' ? this.host() : this.guest();
    this.attach();
  }

  private host(handover?: Handover, settings?: Settings): HostSession {
    const { cityOf, room, id, name } = this;
    return new HostSession({ cityOf, room, id, name, handover, settings, onReplaced: (epoch) => this.rejoin(epoch) });
  }

  private guest(epoch?: number, onNobody?: () => void): GuestSession {
    const { room, id, name } = this;
    return new GuestSession({ room, id, name, epoch, onNobody, onTakeOver: (handover) => this.swap(this.host(handover, this.ui.settings)) });
  }

  /** This phone slept through its own match. If another one hosts by now, sit down there. */
  private rejoin(epoch: number): void {
    const old = this.inner as HostSession;
    const copy = old.handover();
    old.close();
    this.swap(this.guest(epoch, () => this.swap(this.host({ copy, epoch: epoch - 1 }, this.ui.settings))));
  }

  private swap(next: HostSession | GuestSession): void {
    for (const d of this.detach) d();
    this.inner = next;
    this.attach();
  }

  private attach(): void {
    const { inner } = this;
    const mirror = () => {
      const ui = inner.getUi();
      // While looking for the new host, stay on the map instead of jumping back to a waiting screen.
      if (ui.stage === 'connecting' && this.view) this.update({ ...ui, stage: 'match', trouble: 'reconnecting' });
      else this.update(ui);
    };
    const look = () => {
      const view = inner.getView();
      if (view || inner.getUi().stage === 'lobby') this.show(view);
    };
    this.detach = [inner.subscribe(mirror), inner.onView(look), inner.onEvents((events) => this.happen(events))];
    look();
    mirror();
  }

  send: Session['send'] = (c) => this.inner.send(c);
  pause: Session['pause'] = (paused) => this.inner.pause(paused);
  start: Session['start'] = () => this.inner.start();
  toLobby: Session['toLobby'] = () => this.inner.toLobby();
  setSettings: Session['setSettings'] = (settings) => this.inner.setSettings(settings);
  takeSeat: Session['takeSeat'] = (seat) => this.inner.takeSeat(seat);
  leave: Session['leave'] = () => this.inner.leave();
}
