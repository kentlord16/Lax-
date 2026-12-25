// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring' | 'stays';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 6,
  items: [
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short ring you up. One night, just your own man, a letter grade at the end, and a hat if they get to like you.', go: 'ring' },
    { icon: 'book', name: 'WATCH THE RING', text: 'It closes on your man as a pass gets there: SHOOT as it goes green. Orange is one of theirs about to let go: CHECK on green and up goes his stick.', go: 'book' },
    { icon: 'tape', name: 'MIXES', text: 'In WINNER STAYS some perks go together. Carry the two and win, and there’s a third in the draft, made of both. Sixteen to find.', go: 'stays' },
  ],
};
