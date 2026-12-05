# Tasks for the `job-seek-game` repository

These changes belong in the game repository, **not** here. They make the game work well inside the portfolio iframe.

## 1. Listen for pause/resume from the portfolio

The portfolio sends, with `targetOrigin` = the game's origin:

```js
{ source: 'jessica-portfolio', type: 'pause' }   // window minimized/closed, or playlist started
{ source: 'jessica-portfolio', type: 'resume' }  // user clicked "Click to play"
```

Add a listener once, after creating the `Phaser.Game` (for example in `main.js`). **Always check the origin.**

```js
// Origins allowed to control the game (portfolio in production + local dev).
const PORTFOLIO_ORIGINS = [
  'https://jessicalopesvs.github.io', // TODO: your portfolio's origin (custom domain?)
  'http://localhost:5173',
  'http://localhost:4173',
];

window.addEventListener('message', (event) => {
  if (!PORTFOLIO_ORIGINS.includes(event.origin)) return;
  const { source, type } = event.data ?? {};
  if (source !== 'jessica-portfolio') return;

  if (type === 'pause') {
    // Reuse the game's own pause logic, so the pause menu shows and the timers stop.
    game.events.emit('external-pause');
    game.sound.pauseAll();
  } else if (type === 'resume') {
    game.sound.resumeAll();
    game.events.emit('external-resume'); // optional: the game can stay on its pause menu instead
  }
});
```

Then, in the gameplay scene, connect these events to the existing pause/unpause code that Esc/P already uses:

```js
this.game.events.on('external-pause', () => this.openPauseMenu());   // same as pressing P
this.game.events.on('external-resume', () => { /* usually nothing: let the player unpause */ });
```

> Tip: the game already pauses on blur. Keep that. The message covers the cases where
> the iframe is hidden but the page still has focus (minimize, the playlist starting).

## 2. (Optional) Report loading progress

The portfolio shows an indeterminate bar until the iframe `load` event. To show real progress
(and to hide the loader only when the assets are ready), post from the Boot/Preload scene:

```js
const parentOrigin = document.referrer ? new URL(document.referrer).origin : '*';
const post = (msg) => window.parent !== window && window.parent.postMessage({ source: 'job-seek-game', ...msg }, parentOrigin);

this.load.on('progress', (value) => post({ type: 'progress', value }));
this.load.on('complete', () => post({ type: 'ready' }));
```

## 3. Re-encode the music (build is about 47 MB, tracks are 4–6.5 MB each)

The music is most of the build. Target **under 1 MB per track**:

```bash
# Ogg Opus at 96 kbps (great for music, supported by Chrome, Firefox and Safari 17+)
for f in public/assets/audio/*.wav public/assets/audio/*.mp3; do
  ffmpeg -i "$f" -c:a libopus -b:a 96k -vbr on "${f%.*}.ogg"
done
# Fallback for older Safari: AAC 96 kbps
for f in public/assets/audio/*.wav public/assets/audio/*.mp3; do
  ffmpeg -i "$f" -c:a aac -b:a 96k "${f%.*}.m4a"
done
```

Then let Phaser pick the format the browser supports:

```js
this.load.audio('theme', ['assets/audio/theme.ogg', 'assets/audio/theme.m4a']);
```

Other quick wins:

- Mono instead of stereo for SFX (`-ac 1`) and 64 kbps for short effects.
- Load only the level-1 music in Preload, and stream or load the other tracks later.
- Check the result with `npx vite build`, then `du -sh dist`.

## 4. Keep `help-jessica-beta.zip` out of git

```bash
echo "help-jessica-beta.zip" >> .gitignore
echo "*.zip" >> .gitignore            # optional: no build archives at all
git rm --cached help-jessica-beta.zip  # stop tracking it, keep the local file
git commit -m "chore: stop tracking beta zip"
```

If the zip is already in the history and the repository is large, rewrite the history with
`git filter-repo --path help-jessica-beta.zip --invert-paths` (coordinate before force-pushing).
Publish beta builds as **GitHub Release** assets instead.

## 5. Small checks for iframe embedding

- [ ] Phaser config has `pixelArt: true` (or `render: { pixelArt: true }`) so scaling stays sharp.
- [ ] `scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 480, height: 270 }`.
- [ ] Keyboard input listens on `window` (Phaser's default), so focus on the iframe document is enough.
- [ ] Audio unlock: Phaser unlocks audio on the first click or key press. “Click to play” in the portfolio provides that gesture.
- [ ] The game's `vite.config.js` has `base: './'` (or `/job-seek-game/`) so assets load on GitHub Pages.
- [ ] Nothing sends `X-Frame-Options: DENY` or `frame-ancestors 'none'` (GitHub Pages doesn't by default).
