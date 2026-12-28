# VF Companion for USC

A volforce calculator and chart recommender for [Unnamed SDVX Clone](https://github.com/Drewol/unnamed-sdvx-clone). Choose your `maps.db` and it shows your volforce, best 50, skills, history, and which charts are most worth playing next.

`maps.db` is read inside your browser. It is never uploaded and never changed.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. In this folder:

```
npm ci
npm run dev
```

The app opens at `http://localhost:5174`. Press **Choose maps.db** and pick the file in your USC folder. Change the language with the 🌐 button. Press Ctrl+C in the terminal to stop.

In Chrome and Edge the app can read the file again by itself after you play. In other browsers, press **Update** and choose it again.

## Good to know

- The **VF6 / VF7** buttons in the profile change the formula everywhere. USC skins do their own calculation, so totals may still differ.
- Only converts of official charts count. Fan charts have no decimal level or radar, so they are left out.
- Plays with auto options, or with timing windows wider than normal, do not count.
- Chances are estimates. They were tuned with arcade players and checked with only one USC player.
- The chart list, jackets and chart images come from the internet. Nothing about you or your scores is sent.

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Type check and final build in `dist` |
| `npm run check -- <maps.db>` | Shows volforce, matches and what was left out |
| `npm run calibrate -- <maps.db>` | Compares predictions with past sessions |
| `npm run charts` / `npm run usc-charts` | Refreshes the chart list / the list of known USC charts |

Fan project. Data: Kamaitachi / Tachi and SDVX Index.
