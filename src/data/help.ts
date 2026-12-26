import type { IconName } from './icons.ts';

export const HELP: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'target', title: 'Your mission wins the match', text: 'Everybody has a different one, and nobody knows yours until its last step. Tap the line at the top to read it.' },
  { icon: 'rifles', title: 'Select and move', text: 'Tap a unit on the map or in the bottom row. Swipe the row for more units. Tap its button again to find it. Tap a place, building or rival to send it there. Hold to queue another order.' },
  { icon: 'lieutenant', title: 'Read a team’s tag', text: 'The coloured shape shows the owner, the number counts units and the bar shows average health. A gold star means the Head is in range, silver a lieutenant. Select the team to see the bonuses. The yellow dot in the bottom row means idle.' },
  { icon: 'money', title: 'Goods', text: 'Put soldiers into a bank, market, fuel station or metalworks. Your vans then bring its goods home by themselves.' },
  { icon: 'barracks', title: 'Buildings', text: 'Close the unit panel with ×, then tap a building marker. Produce makes units, Convert changes the building, and Route chooses a depot for its goods.' },
  { icon: 'build', title: 'The Build button', text: 'Everything is made from there: units, buildings and roads. If something is missing for it, the button takes you there first.' },
  { icon: 'station', title: 'Getting around', text: 'Teams take the {ride} by themselves where it is quicker: 15 seconds from any {stop} to any other that no rival holds. A solid line shows the ride. For a lift, select a team, tap Ride, choose a vehicle and tap a destination.' },
  { icon: 'van', title: 'Vans and crews', text: 'They find work automatically. Select a van and tap Load to pick up a team. It drops the team at the destination and returns to work. Collect assigns it to one site. Auto clears that assignment.' },
  { icon: 'truck', title: 'Truck transport', text: 'Build a truck at a garage. Load picks up a team of up to three units on foot. Tap the destination even while the truck is on its way. They stay together until you tap Unload, which needs a free team slot.' },
  { icon: 'express', title: 'Roads and bridges', text: 'Crews build express roads, on which your vans go two and a half times as fast, and tunnels, tracks, bridges and road blocks. Breachers cut them, and the {bridges} too.' },
  { icon: 'head', title: 'What the others are up to', text: 'Tap the eye next to the map. An agent within 110 metres of a rival’s Head learns their mission in three steps: what, where and how far. A telecom site within 450 metres does it too, four times slower. The rival notices that somebody listened, so watch your own Head.' },
  { icon: 'agent', title: 'Agents', text: 'They pass for ordinary people. Leave one in a rival’s building for half a minute and you get a share of what goes through it.' },
  { icon: 'engage', title: 'Who beats whom', text: 'Rifles beat breachers, breachers beat vehicles, armoured cars beat rifles. People inside a building take half the damage, except from breachers.' },
  { icon: 'head', title: 'Your Head', text: 'Teams within 260 metres of it fight 30% harder and take buildings faster, and whatever is made in its building is made 60% faster. But lose it and you are out.' },
  { icon: 'lieutenant', title: 'Lieutenants', text: 'Your Head can lead six squads, and an armoured car counts as two. Each lieutenant from a safe house adds four, and makes teams nearby fight 15% harder.' },
  { icon: 'comms', title: 'Telecom sites', text: 'Hold one to see everybody who moves within 450 metres of it, walls or not.' },
];
