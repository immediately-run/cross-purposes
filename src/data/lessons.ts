import type { View } from '../sim/view.ts';
import type { IconName } from './icons.ts';

export interface Lesson {
  icon: IconName;
  text: string;
}

/** What to try next, worked out from what has been done already. */
export function lessonOf(view: View, picked: boolean, opened: boolean): Lesson | null {
  const mine = view.sites.filter((s) => s.owner === view.me);
  const goal = view.mission.sites[0];
  const moving = view.own.some((o) => o.orders.length > 0);
  const goods = view.routes.filter((r) => r.kind === 'gather').length;
  if (mine.length < 2 && !moving) {
    return picked
      ? { icon: 'target', text: 'Now tap a building nearby: a bank, a market, a fuel station or metalworks. The team walks there and takes it.' }
      : { icon: 'rifles', text: 'Your teams are at the bottom of the screen. Tap the one with rifles.' };
  }
  if (mine.length < 2) return { icon: 'rifles', text: 'They are on their way. Drag the map to look around, and tap the small map to jump. A building takes 10 seconds to take.' };
  if (goods < 2) return { icon: 'money', text: 'Yours. Vans now bring its goods home by themselves. Take another one, of a different kind.' };
  if (view.crews[0] + view.vans[0] < 6 && mine.length < 5) {
    return opened
      ? { icon: 'van', text: 'Your headquarters makes vans, crews and rifles. Make one more van and one more team of rifles.' }
      : { icon: 'hq', text: 'With no team selected, tap your headquarters, the building with the flag.' };
  }
  if (!mine.some((s) => s.facility && s.facility !== 'hq') && !view.jobs.some((j) => j.kind === 'convert')) {
    return { icon: 'crew', text: 'Tap any other building of yours and turn it into barracks. A crew drives there and does it.' };
  }
  if (view.sites[goal].owner !== view.me) return { icon: view.mission.kind, text: 'Now your mission: tap the line at the top to see it, then send rifles to the marked building.' };
  if (!view.routes.some((r) => r.kind === 'haul')) return { icon: 'route', text: 'The meeting place is yours. Tap the line at the top and start the supply run.' };
  const { res, have, need } = view.mission;
  if (view.goods[res] < 100 && have < need) {
    return { icon: res, text: `You are short of ${res}. Take more buildings that give it: their markers show the same sign as at the top.` };
  }
  if (view.vans[0] < view.vans[1]) return { icon: 'van', text: 'You may have more vans than you do. Make one at your headquarters or a depot: they carry everything.' };
  if (view.vans[1] < 8 && !view.jobs.some((j) => j.facility === 'depot')) {
    return { icon: 'depot', text: 'You have all the vans one headquarters can handle. Turn a building into a depot, best near your mission, and make more.' };
  }
  const road = view.links.some((l) => l.kind === 'express') || view.jobs.some((j) => j.kind === 'link');
  if (!road && view.goods.metal > 180) return { icon: 'express', text: 'Vans go twice as fast on an express road. Tap the hammer, choose the road, then tap your headquarters and the meeting place.' };
  if (view.mission.stage < 2) return { icon: 'haul', text: 'Keep the goods coming: more vans, more sites. Soon everybody will know where you deliver, so put soldiers there.' };
  return null;
}
