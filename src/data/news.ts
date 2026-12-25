// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 5,
  items: [
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short ring you up. One night, just your own man, a letter grade at the end, and a hat if they get to like you.', go: 'ring' },
    { icon: 'book', name: 'WATCH THE RING', text: 'It closes on your man as a pass gets there: SHOOT as it goes green. Orange is one of theirs about to let go: CHECK on green and up goes his stick.', go: 'book' },
    { icon: 'belt', name: 'THE LEAGUE BELT', text: 'The top four play off every week, and the winner’s captain wears the belt till somebody takes it off him.', go: 'league' },
  ],
};
