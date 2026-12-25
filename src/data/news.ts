// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league' | 'ring';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 4,
  items: [
    { icon: 'phone', name: 'THE RINGER', text: 'Crews a man short ring you up. One night, just your own man, a letter grade at the end, and a hat if they get to like you.', go: 'ring' },
    { icon: 'belt', name: 'THE LEAGUE BELT', text: 'The top four play off every week, and the winner’s captain wears the belt till somebody takes it off him.', go: 'league' },
    { icon: 'rapid', name: 'RAPID FIRE', text: 'Sixty seconds, one chance after another. Goals on the trot are worth up to five times as much.', go: 'rapid' },
  ],
};
