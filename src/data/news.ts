// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring' | 'stays' | 'barrage' | 'round' | 'six';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 8,
  items: [
    { icon: 'six', name: 'SIX DOWN', text: 'A new goalie every day, with habits. Six shots, six bottles: figure him out.', go: 'six' },
    { icon: 'barrage', name: 'BARRAGE', text: 'You’re in net with three bottles on the cage. How late can you last?', go: 'barrage' },
    { icon: 'mask', name: 'MASK OFF', text: 'Four straight past a goalie and his mask comes off. It’s yours.', go: 'quick' },
    { icon: 'hands', name: 'PASS THE PHONE', text: 'Two to six of you, one phone, the same shots. Last place owes.', go: 'round' },
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short call you up for the night. Do right by them and get their hat.', go: 'ring' },
    { icon: 'clear', name: 'AFTER HOURS', text: 'Beat the king in WINNER STAYS and it gets later. Every hour has its own rules.', go: 'stays' },
  ],
};
