# Ads

Ads are the game's only income, so they sit where they cost the player least. Everything lives in
`src/ads.ts`; the rewarded button is `src/ui/adoffer.ts`.

## What shows, and when

| Placement | Kind | When |
|---|---|---|
| **Double it** | rewarded | results screen after a game that paid at least $20 (doubles the game's own pay, up to $200; never bets, trophies or bounties), and the same after a Block Party game |
| **Save your streak** | rewarded | results screen when a loss just broke a win streak of 3 or more |
| **Daily double** | rewarded | the once-a-day streak card |
| **2X pass boost** | rewarded | Street Pass screen, once a day: double pass XP for the next 3 games |
| **Open it now** | rewarded | The Drop, when no crate is waiting: cracks the one on charge (3 a day) |
| **Double the drop** | rewarded | The Drop's reveal: doubles the crate's cash, up to $200 |
| **New three** | rewarded | Winner Stays On, at the draft once the free redraw is gone (up to 3 a run) |
| **One more shot** | rewarded | Winner Stays On, after the loss: buys back into the run, once a run (in-game cash works too) |
| **+15 seconds** | rewarded | Rapid Fire, when the minute's up: carries on from where you were, once a go (never in today's sixty or a friend's dare) |
| **Double the takings** | rewarded | the Circuit map, when your blocks have paid their cut |
| **One more bag** | rewarded | after opening a gear bag, or with none waiting: once a day |
| **Between games** | interstitial | when leaving a results screen: only from the player's 4th game on, at most every 3rd finished game, and never within 3 minutes of the last ad. Never before a live online rematch, never after a quit, never during play |
| **Menu banner** | display | the side column of the home screen, only if a slot id is set |

A rewarded button only appears once the network says an ad is ready; if the player skips it, they get
nothing and the offer asks again.

## Switching it on (web build)

The web build uses Google's **Ad Placement API** for H5 games (AdSense / Ad Manager "H5 Games Ads").

1. Get an AdSense account and apply for H5 Games Ads for the site (`kentlord16.github.io` or your own domain).
   Google reviews the site; a custom domain is usually easier to get approved than a github.io subdomain.
2. In the repo: **Settings → Secrets and variables → Actions → Variables**, add
   - `VITE_ADSENSE_CLIENT` = your publisher id, `ca-pub-XXXXXXXXXXXXXXXX`
   - `VITE_ADSENSE_SLOT` = (optional) a display ad unit id for the menu banner
3. Push to main. The deploy builds with them and ads go live.
4. Add an `ads.txt` at the site root if AdSense asks for one (put it in `public/ads.txt`).

Consent (GDPR/US state privacy): set up Google's consent message (Privacy & messaging in AdSense);
the ad script shows it. Nothing in the game needs to change.

## Trying it without an account

Open the game with `?adtest` on the URL (or run `npm run dev`): a stand-in "YOUR SPONSOR HERE" card
plays in place of each ad (5 s for rewarded, 3 s between games), so the whole flow can be checked.
With a real client id, `?adtest` also turns on Google's test ads (`data-adbreak-test`).

## Phone apps (later)

In the Capacitor builds, the same three calls (`rewarded`, `between`, `bannerSlot`) are the place to
plug AdMob (`@capacitor-community/admob`): keep the caps in `between`, swap the provider underneath.
