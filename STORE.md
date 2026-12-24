# App Store kit

Everything a listing needs that can be made from this repo, and what still needs a person.

## What's here

| File | What |
|---|---|
| `store/appstore-1024.png` | The icon, 1024 x 1024, no transparency (Apple rounds the corners). Made by `tools/blender/icon.py` + `icon_pack.py`, which also write the web icons in `public/` |
| `store/shot-1.jpg` ... `shot-5.jpg` | Captioned screenshots, 2796 x 1290 (6.7 inch, landscape), of the real game. Made by `scripts/store-shots.cjs` |

Re-make the pictures whenever the look changes: old screenshots are a common reason for rejection.

## Listing copy

**Name** (30 max): Concrete Lax: Box Lacrosse

**Subtitle** (30 max): Street sports with no brakes

**Promotional text** (170 max): Win and you keep the floor. Lose and somebody else has next. How long can
your crew stay on? A new daily run every day, the same for everyone.

**Keywords** (100 max): `lacrosse,lax,street,arcade,sports,hockey,box,goal,crew,pickup,league,shootout,3v3,run,draft,indoor`

**Description**

> Five runners, one goalie, boards all the way round. Concrete Lax is street box lacrosse: fast, loud and a
> little mean.
>
> PICK IT UP IN A MINUTE. Five quick drills teach you by playing. One thumb moves, the other shoots, passes,
> dodges and hits.
>
> WIN AND STAY ON. First to five goals. Win and you keep the floor and draft a perk: a heavier shot, a goalie on
> a hot streak, long shots worth two. Every fifth game a king shows up. One loss ends it.
>
> THE DAILY RUN. The same crews and the same perks for everyone, one go a day.
>
> FILL THE METER, GO OFF. String moves together, build GRIT, and turn it loose. Save up two bars for a RAMPAGE.
>
> TAKE THE CITY. Ten crews on their own floors, from a chain-link lot to a neon rooftop. Beat them and poach
> their players.
>
> There's more: a weekly league with promotion, a knockout cup, clutch moments, dares from the stands, 3 on 3,
> shootouts, and online games with a friend by a four-letter code.
>
> Free to play, paid for by ads. Nothing to buy, and nothing that sells you a win.

## Before submitting (needs a person)

1. **Apple Developer account**, a Mac with Xcode, then the steps in README "Phone builds". Add these before
   `npx cap sync`. Each one is used as soon as it's there and skipped if it isn't:

   ```bash
   npm i @capacitor/haptics @capacitor/local-notifications @capacitor/preferences @capacitor-community/in-app-review
   ```

   | Plugin | What it switches on |
   |---|---|
   | `haptics` | the buzz in the hand (iPhones ignore the web's vibrate call): `src/game/haptics.ts` |
   | `local-notifications` | "the drop's in" and "your streak's on the line": one a day at most, never at night, and only after they've said yes in the game. What gets sent and when: `src/nudge.ts` |
   | `preferences` | a copy of the save where the phone's own backup picks it up: `src/keep.ts` |
   | `in-app-review` | the phone's five stars, asked for after a good win and rarely: `src/rate.ts` |
2. **Ads in the app** need AdMob rather than the web ads: see the end of ADS.md. That also means the App
   Tracking Transparency prompt and an honest App Privacy form.
3. **Privacy policy URL**: required, ads or not. There's a draft at `public/privacy.html`, which goes up with the
   site (`.../Lax-/privacy.html`). It describes what the code does today. Read it through before you use it, and
   change it if you add AdMob, analytics or a server of your own.
4. **Age rating**: answer the questionnaire for cartoon violence (hits, a first-person scrap) and for side
   bets made with in-game cash that can't be bought or cashed out. Side bets can raise the rating as simulated
   gambling; dropping them from the app build is the simple way to avoid that.
5. **Play it on real phones**, an old one included. Frame rate has only been checked in a software renderer;
   the game steps its own picture quality down when it runs slow.
6. **Name check**: search the store and trademarks for "Concrete Lax" first.
