// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring' | 'stays' | 'barrage';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 8,
  items: [
    { icon: 'barrage', name: 'BARRAGE', text: 'You’re in net. Three bottles on the cage, one thumb, and every shot that gets by you knocks one off. How late can you last?', go: 'barrage' },
    { icon: 'mask', name: 'MASK OFF', text: 'Every goalie’s got a mask of his own. Put four straight past him and it comes off, and it’s yours to wear.', go: 'quick' },
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short ring you up. One night, just your own man, a letter grade at the end, and a hat if they get to like you.', go: 'ring' },
    { icon: 'book', name: 'WATCH THE RING', text: 'It closes on your man as a pass gets there: SHOOT as it goes green. Orange is one of theirs about to let go: CHECK on green and up goes his stick.', go: 'book' },
    { icon: 'clear', name: 'AFTER HOURS', text: 'Beat the king in WINNER STAYS and it’s 10 PM. Then midnight. Every hour has rules of its own, all the way to sunrise. And some perks go together now: carry two, make a third.', go: 'stays' },
  ],
};
