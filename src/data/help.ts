import type { IconName } from './icons.ts';

export const HELP: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'target', title: 'Your mission wins the match', text: 'Everybody has a different one, and nobody knows yours until its last step. Tap the line at the top to read it.' },
  { icon: 'rifles', title: 'Teams', text: 'Tap one of your teams at the bottom, then tap a place, a building or a rival. Hold instead of tapping to add another order after the first.' },
  { icon: 'money', title: 'Goods', text: 'Put soldiers into a bank, market, fuel station or metalworks. Your vans then bring its goods home by themselves.' },
  { icon: 'barracks', title: 'Buildings', text: 'Tap a building of yours to turn it into barracks, a garage, a safe house, a workshop or a depot.' },
  { icon: 'build', title: 'The Build button', text: 'Everything is made from there: units, buildings and roads. If something is missing for it, the button takes you there first.' },
  { icon: 'station', title: 'Getting around', text: 'Teams take the metro by themselves where it is quicker: 15 seconds from any station to any other that no rival holds. For other long ways, select a team and tap Van.' },
  { icon: 'van', title: 'Vans and crews', text: 'They find their own work. Tap one to give it an order: a van collects from the building you tap, carries the team you tap, or goes where you tap.' },
  { icon: 'express', title: 'Roads and bridges', text: 'Crews build express roads, on which your vans go two and a half times as fast, and tunnels, tracks, bridges and road blocks. Breachers cut them, and the Danube bridges too.' },
  { icon: 'head', title: 'What the others are up to', text: 'Tap the eye next to the map. An agent within 110 metres of a rival’s Head learns their mission in three steps: what, where and how far. A telecom site within 450 metres does it too, four times slower. The rival notices that somebody listened, so watch your own Head.' },
  { icon: 'agent', title: 'Agents', text: 'They pass for ordinary people. Leave one in a rival’s building for half a minute and you get a share of what goes through it.' },
  { icon: 'engage', title: 'Who beats whom', text: 'Rifles beat breachers, breachers beat vehicles, armoured cars beat rifles. People inside a building take half the damage, except from breachers.' },
  { icon: 'head', title: 'Your Head', text: 'Teams within 260 metres of it fight 30% harder and take buildings faster, and whatever is made in its building is made 60% faster. But lose it and you are out.' },
  { icon: 'lieutenant', title: 'Lieutenants', text: 'Your Head can lead six squads, and an armoured car counts as two. Each lieutenant from a safe house adds four, and makes teams nearby fight 15% harder.' },
  { icon: 'comms', title: 'Telecom sites', text: 'Hold one to see everybody who moves within 450 metres of it, walls or not.' },
];
