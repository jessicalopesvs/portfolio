---
title: "How I built “Help Jessica Get a Job”"
date: 2026-12-15
summary: "Phaser 3, Vite, Vitest and a lot of pixels: notes from building a game about job hunting."
tags: [gamedev, phaser, javascript]
cover: ../../assets/blog_how_i_build_1.jpeg
---

Looking for a developer job can feel like a challenging platformer: you jump, you shoot your shot, you miss, you respawn and you try again. So I made it one. 

My story is like that of many immigrants who leave their country to look for challenges far from home. Back in 2023 I had the idea for this game and started studying game mechanics, animation and pixel art, but life got in the way. After a master's degree and the advances in AI, it finally made it off the paper and into the IDE.

![Notebook page with pencil sketches of enemies and a walk cycle](../../assets/blog_how_i_build_1.jpeg)

*My 2023/24 notebook: early enemy sketches and an animation study*

## The stack

- **Phaser 3** for rendering, physics, input and audio
- **Vite** for the dev server and the production build
- **Vitest** for unit tests of the game logic
- Hand-drawn and AI-generated (**PixelLab**) **pixel art**

## Pixel-perfect on any screen

The game renders at a native resolution of **480×270** (16:9) and uses Phaser's `Scale.FIT` to fill whatever space it gets. On this portfolio the window opens at exactly 2× (960×540). When you maximize it, the window picks the biggest *whole-number* scale that fits your screen, so every pixel stays crisp.

## Keyboard first

The game is played with the keyboard only:

- `A` / `D` or arrows to walk
- `Space` to jump
- `J` to shoot, `K` for the special, `L` to dash
- `Esc` or `P` to pause

When it loses focus it pauses itself, which is why the portfolio shows a “Click to play” overlay whenever the game window isn't focused.

## What I learned

What would have taken me months went much faster with Claude Code, but I still needed what I had studied in the past and in my master's to debug and guide it.

This journey taught me that making a game is mostly about listening to how it feels to play. I started with a design document and placeholder blocks, then built three stages with Phaser 3 and Vite, but playtesting taught me the most. Shots that looked right on screen barely touched their targets, the jump was lower than Jessica's own height, and 23 enemies in one stage broke the pacing, so I cut them to 15. I also learned to let go of ideas that weren't working, including an extra meter in the interview stage and an entire fourth level. On the technical side, I learned to describe levels as text files checked by an automatic validator, to back the game with automated tests, and to deploy it continuously with GitHub Pages. I used AI tools along the way, PixelLab for art and Claude Code as a pair programmer, which showed me that the design decisions still had to be mine. The most important of those was that no human character ever dies: every shot is an argument, and people are convinced rather than defeated. That rule taught me that mechanics can carry meaning, and that a game about job hunting is really a game about persistence.

## What's next

- Smaller audio files (the music is the heaviest part of the build), and some art and animation adjustments
- Pause/resume messages from this portfolio, so minimizing the window or starting the playlist pauses the game
- Story and dialogue
