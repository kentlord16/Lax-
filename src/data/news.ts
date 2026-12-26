// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring' | 'stays' | 'barrage' | 'round';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 8,
  items: [
    { icon: 'barrage', name: 'BARRAGE', text: 'You’re in net with three bottles on the cage. How late can you last?', go: 'barrage' },
    { icon: 'mask', name: 'MASK OFF', text: 'Four straight past a goalie and his mask comes off. It’s yours.', go: 'quick' },
    { icon: 'hands', name: 'PASS THE PHONE', text: 'Two to six of you, one phone, the same shots. Last place owes.', go: 'round' },
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short ring you up for the night. Do right by them and get their hat.', go: 'ring' },
    { icon: 'book', name: 'WATCH THE RING', text: 'SHOOT as it goes green. An orange one’s theirs: CHECK on green and up goes his stick.', go: 'book' },
    { icon: 'clear', name: 'AFTER HOURS', text: 'Beat the king in WINNER STAYS and it gets later. Every hour has its own rules.', go: 'stays' },
  ],
};
