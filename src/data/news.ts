// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book' | 'quick' | 'league';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 3,
  items: [
    { icon: 'belt', name: 'THE LEAGUE BELT', text: 'The top four play off every week, and the winner’s captain wears the belt till somebody takes it off him.', go: 'league' },
    { icon: 'storm', name: 'REAL WEATHER', text: 'Rain, snow, fog, high wind and thunderstorms, changing every three hours. The rougher it is, the more a win pays.', go: 'quick' },
    { icon: 'rapid', name: 'RAPID FIRE', text: 'Sixty seconds, one chance after another. Goals on the trot are worth up to five times as much.', go: 'rapid' },
  ],
};
