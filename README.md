<img src="assets/icon.svg" width="64" height="64" alt="">

# Overburden

*Overburden*: the rock that lies on top of what you want. Also what you owe.

**[Play it in the browser](https://sakorkko.github.io/overburden/)**

A game about digging down through a dried-out sea on Mars to pay off a debt. Dig, haul, sell, buy a better drill, and climb home on the last of the fuel. Something is sitting on every door on the way down.

It runs in the browser on WebGPU, or on WebGL 2 where there is no WebGPU. The first lease takes an evening. Later leases are shorter and harder.

## Controls

| Key | What it does |
| --- | --- |
| Arrows or WASD | Drive, dig and fly. Better parts also dig sideways in mid-air, and up |
| Space or E | Sonar |
| 1 to 5 | Spare flask, tar patch, blasting charge, pit prop, phosphor flare. The last three come with the first three pumps |
| Enter | Open the dock, or take what lies in front of you |
| M | Chart |
| L | Logbook |
| Esc | Pause and settings |

The game saves by itself, in the browser.

## Running it

```sh
pnpm install
pnpm dev
```

`pnpm build` writes a static site to `dist` that works from any path.

Three switches in the address help while working on it: `?dev` skips the title and puts `__game` on the page, `?seed=7` picks the plot of a new lease, and `?webgl` turns WebGPU off.

## How it is put together

- `src/sim` is the whole game without a picture: plain TypeScript that steps 120 times a second, reports what happened as events, and also runs in Node.
- `src/view` draws it with three.js, `src/audio` plays the recorded sounds and makes the rest as it is needed, and `src/ui` is everything made of words. They read the game and react to its events, and only change it through `game.act`.

Every picture, the music, the voices and whatever has a note in it are made in code. The two typefaces, Besley and Courier Prime, come under the [SIL Open Font License](src/ui/fonts/OFL.txt). Sound effects made with [ElevenLabs](https://elevenlabs.io).
