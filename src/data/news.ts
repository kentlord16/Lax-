// What's come along since they last looked: one card, once, for people who already play. Bump `v` with each lot.
export interface NewsItem {
  icon: string;
  name: string;
  text: string;
  go: 'rapid' | 'you' | 'book';
}
export const NEWS: { v: number; items: NewsItem[] } = {
  v: 1,
  items: [
    { icon: 'rapid', name: 'RAPID FIRE', text: 'Sixty seconds, one chance after another. Goals on the trot are worth up to five times as much.', go: 'rapid' },
    { icon: 'crew', name: 'THAT’S YOU', text: 'Pick your face, your name and your number. He’s your captain, everywhere you go.', go: 'you' },
    { icon: 'book', name: 'THE PLAYBOOK', text: 'Eighteen moves, shown to you by the people who do them. Then it’s your go.', go: 'book' },
  ],
};
