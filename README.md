# VF Companion for USC

Volforce, goals and a MAXXIVE gauge for [Unnamed SDVX Clone](https://github.com/Drewol/unnamed-sdvx-clone).

| Folder | What it is |
|---|---|
| `app/` | The app: reads `maps.db` and shows volforce, best 50, skills and recommendations. See its README. |
| `skin/` | [Nightfall](https://github.com/Hoshikara/Nightfall) with VF6, VF7, exact levels and the goals from the app |
| `client/` | Changes to USC: MAXXIVE gauge, jump to a chart from the app, FPS limit in the settings |

## Easy setup

With `vf-companion-usc-setup-<version>.zip` you do not have to build anything:

1. Extract it, close USC and open `setup.bat`.
2. Choose the `usc-game.exe` you play with now. Setup makes a copy next to it and does not change the original.
3. Open `usc-game.exe` in the new "... MAXXIVE" folder.

Your songs stay where they are. To use another songs folder: Settings > Game > Songs folder path.
When there is a new version, the app shows an **Update** button.
Versions up to 0.4.3 don't have it: put `vf-companion-usc-updater.bat`, from the release, in the "... MAXXIVE" folder and open it.

To use the app on your phone, press **Connect a phone** in the app on the PC. Windows asks for permission once. Both devices must be on the same home network, and the connection is not encrypted.

## Build the modified USC

You need Git, Node.js 22 and [MSYS2](https://www.msys2.org) in `client/tools/msys64`, with these UCRT64 packages:
`cmake curl freetype gcc libarchive libiconv libjpeg-turbo libogg libpng libvorbis ninja sdl2-compat zlib`
(each one starts with `mingw-w64-ucrt-x86_64-`).

In Git Bash, inside `client/`:

```
git clone --recursive https://github.com/Drewol/unnamed-sdvx-clone source
git -C source checkout $(cat BASE)
git -C source submodule update --init --recursive
git -C source apply ../usc.patch
bash build.sh
```

Then copy your USC folder to `client/game`, the `skin` folder to `client/game/skins/Nightfall-VF`, and run `bash install.sh`.
To open the app with the game, run `npm ci` and `npm run package` in `app/`, and copy the folder it makes in `release/` to `client/companion`.

Use a copy of your game. The original USC reads MAXXIVE scores in `maps.db` as failed.

## Good to know

- How fast the MAXXIVE gauge rises comes from a single measurement made by a fan. The drops are documented by two sources.
- The original USC was released by its authors under the MIT license, which asks for their notice to stay with every copy: `client/LICENSE.md`.
- The skin is based on [Nightfall](https://github.com/Hoshikara/Nightfall) by Hoshikara and belongs to its author.
