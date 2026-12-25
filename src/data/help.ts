import type { IconName } from './icons.ts';

export const HELP: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'target', title: 'Your mission wins the match', text: 'Everybody has a different one, and nobody knows yours until its last step. Tap the line at the top to read it.' },
  { icon: 'rifles', title: 'Teams', text: 'Tap one of your teams at the bottom, then tap a place, a building or a rival. Hold instead of tapping to add another order after the first.' },
  { icon: 'money', title: 'Goods', text: 'Put soldiers into a bank, market, fuel station or metalworks. Your vans then bring its goods home by themselves.' },
  { icon: 'barracks', title: 'Buildings', text: 'Tap a building of yours to turn it into barracks, a garage, a safe house, a workshop or a depot.' },
  { icon: 'build', title: 'The network', text: 'Crews build express roads, on which your vans go twice as fast, and tunnels, tracks, bridges and road blocks. Breachers cut them, and the Danube bridges too.' },
  { icon: 'agent', title: 'Agents', text: 'They pass for ordinary people. Leave one in a rival’s building for half a minute and you get a share of what goes through it.' },
  { icon: 'engage', title: 'Who beats whom', text: 'Rifles beat breachers, breachers beat vehicles, armoured cars beat rifles. People inside a building take half the damage, except from breachers.' },
  { icon: 'head', title: 'Your Head', text: 'Keep the Head safe. Lose it and you are out.' },
  { icon: 'lieutenant', title: 'Lieutenants', text: 'Your Head can lead six squads, and an armoured car counts as two. Each lieutenant from a safe house adds four.' },
  { icon: 'command', title: 'Reach', text: 'Teams far from your Head, lieutenants and telecom sites get their orders four seconds late and see nothing for you.' },
];
