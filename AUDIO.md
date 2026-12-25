# Sound

Out of the box every sound is synthesised in the browser (`src/game/audio.ts`): hits, checks, the
whistle, goal horn, crowd, rain and wind, a drum-and-bass loop, and an announcer that uses the phone's built-in
speech voice. No files, nothing to license.

## Using real recordings instead

1. Put files in `public/audio/` (mp3, ogg or wav; mp3 is the safe choice for iPhones).
2. List them in `public/audio/manifest.json`. Anything you list replaces the synth for that name.
   Anything you leave out keeps the synth. Give a list of files to pick one at random each time.

```json
{
  "sfx": {
    "bighit": ["hit_heavy_1.mp3", "hit_heavy_2.mp3"],
    "horn": "goal_horn.mp3",
    "cheer": "crowd_cheer.mp3"
  },
  "music": {
    "menu": "menu_loop.mp3",
    "game": ["beat_1.mp3", "beat_2.mp3"]
  }
}
```

### Effect names

| Name | When it plays |
|---|---|
| `pass`, `catch`, `scoop` | ball movement |
| `shot`, `rip` | shot release; `rip` is added on a perfect release |
| `check`, `strip` | stick check lands; ball knocked loose |
| `hit`, `bighit`, `boards` | bump; knock-down; body or ball into the boards |
| `save`, `post`, `net` | goalie stop; pipe; ball in the net |
| `horn`, `buzzer`, `whistle` | goal; shot clock / end of quarter; referee |
| `cheer`, `ooh`, `boo` | crowd reactions |
| `dodge`, `whiff`, `ankles` | dodge; missed swing; defender left standing |
| `grit`, `ready` | going off; meter full |
| `thud`, `bounce` | ball off boards / floor |
| `thunder` | a storm, a second or so after the flash |
| `talk` | the other crew's captain, while his words come up |
| `tick` | the clock running out, counters rolling |
| `click`, `back`, `confirm`, `cash`, `win`, `lose` | menus and results |

The rain, wind and blizzard behind a game (`audio.weather`) and the crowd are made live and can't be swapped for files yet.

`music.menu` loops in the menus, `music.game` during games (turn it off in Settings → "Beat during games").

### Where to get sounds you're allowed to ship

- **Freesound.org**: filter by the CC0 licence. Search: "lacrosse", "hockey boards", "body check",
  "referee whistle", "goal horn", "crowd cheer small", "chain link fence rattle".
- **Pixabay** (sound effects and music) and **Mixkit**: free for commercial use, no credit needed.
- **OpenGameArt.org**: CC0 section for loops.
- Record your own: a stick on a fence post, a ball off a garage door and your friends yelling will
  sound more like this game than anything in a library.

Keep effects short (under a second for hits, two to three for horn and cheer) and loud-normalised to
about the same level. Music loops of 30 to 90 seconds at 96 kbps keep the download small.

If you send files to Claude in a session, say which name each one is for and it can wire up the manifest.
