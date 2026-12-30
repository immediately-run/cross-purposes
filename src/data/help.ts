import { BALANCE } from './balance.ts';
import type { IconName } from './icons.ts';

const { contracts, economy, command, headBack, lead, sight } = BALANCE;

export const HELP: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'haul', title: 'Supply the {place}', text: `Museums and public offices post contracts: so much food, fuel or metal. Everybody may deliver, and whoever brings all of it first gets the points. ${contracts.goal} points win the match, and later contracts bring more.` },
  { icon: 'van', title: 'Your vans do the driving', text: `Tap a contract at the top, then Supply. Vans take the goods out of your stores and keep driving until you stop them. At most half of them work for contracts at a time; the others keep your stores filled.` },
  { icon: 'undo', title: 'A race you lose is not wasted', text: 'If somebody else gets a contract, all that you brought there comes back to your stores, ready for the next one.' },
  { icon: 'money', title: 'Goods', text: 'Put soldiers into a bank, market, fuel station or metalworks. Your vans then bring its goods home by themselves.' },
  { icon: 'rifles', title: 'Select and move', text: 'Tap a unit on the map or in the bottom row. Swipe the row for more units. Tap its button again to find it. Tap a place, building or rival to send it there. Hold to queue another order.' },
  { icon: 'engage', title: 'Guard the way', text: 'Soldiers shoot at rivals’ vans and take part of the load. Put them where vans must pass, or into the contract’s building itself. Nobody can keep a public building, only stand in it.' },
  { icon: 'depot', title: 'Depots and trucks', text: `Every run starts at your nearest headquarters or depot. A depot around the corner makes the runs short, and lets you have ${economy.vansPerDepot} more vans. Trucks from a depot carry as much as three vans, but only by road.` },
  { icon: 'express', title: 'Roads and bridges', text: 'Crews build express roads, on which vehicles go two and a half times as fast, and tunnels, tracks, bridges and road blocks. Breachers cut them, and the {bridges} too.' },
  { icon: 'build', title: 'The Build button', text: 'Everything is made from there: units, buildings and roads. If something is missing for it, the button takes you there first.' },
  { icon: 'barracks', title: 'Buildings', text: 'Close the unit panel with ×, then tap a building marker. Produce makes units, Convert changes the building, and Route chooses a depot for its goods.' },
  { icon: 'station', title: 'Getting around', text: 'Teams take the {ride} by themselves where it is quicker: 15 seconds from any {stop} to any other that no rival holds. A solid line shows the ride. For a lift, select a team, tap Ride, choose a van and tap a destination.' },
  { icon: 'route', title: 'One van, one job', text: 'They find work by themselves. Select a van and tap Assign to have it work for one building or contract only. Load picks up a team. Auto lets it find its own work again.' },
  { icon: 'engage', title: 'Who beats whom', text: 'Rifles beat breachers, breachers beat vehicles, armoured cars beat rifles. People inside a building take half the damage, except from breachers.' },
  { icon: 'head', title: 'Your Head', text: `Teams within ${lead.range} metres of it fight ${Math.round((lead.fight - 1) * 100)}% harder and take buildings faster, and whatever is made in its building is made ${Math.round((lead.make - 1) * 100)}% faster. If you lose it, the next one takes ${headBack} seconds.` },
  { icon: 'command', title: 'Read a team’s tag', text: `The coloured shape shows the owner, the number counts units and the bar shows average health. A gold star means its Head is near. The yellow dot in the bottom row means idle. You can lead ${command} units; an armoured car counts as two.` },
  { icon: 'comms', title: 'Telecom sites', text: `Hold one to see everybody who moves within ${sight.comms} metres of it, walls or not.` },
];
