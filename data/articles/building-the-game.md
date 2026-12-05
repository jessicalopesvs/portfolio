# How I built “Help Jessica Get a Job”

> Draft — edit this file in `data/articles/building-the-game.md`.

Looking for a developer job can feel like a platformer: you jump, you miss, you respawn and you try again. So I made it one.

## The stack

- **Phaser 3** for rendering, physics, input and audio
- **Vite** for the dev server and the production build
- **Vitest** for unit tests of the game logic
- Hand-drawn **pixel art**

## Pixel-perfect on any screen

The game renders at a native resolution of **480×270** (16:9) and uses Phaser's `Scale.FIT` to fill whatever space it gets. On this portfolio the window opens at exactly 2× (960×540). When you maximize it, the window picks the biggest *whole-number* scale that fits your screen, so every pixel stays crisp.

## Keyboard first

The game is played with the keyboard only:

- `A` / `D` or arrows to walk
- `Space` to jump
- `J` to shoot, `K` for the special, `L` to dash
- `Esc` or `P` to pause

When it loses focus it pauses itself, which is why the portfolio shows a “Click to play” overlay whenever the game window isn't focused.

## What's next

- Smaller audio files (the music is the heaviest part of the build)
- Pause/resume messages from this portfolio, so minimizing the window or starting the playlist pauses the game
