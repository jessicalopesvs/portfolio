# Why my portfolio is a desktop from the 2000s

> Draft — edit this file in `data/articles/desktop-portfolio.md`.

A portfolio has two jobs: show personality, and get out of the way of someone in a hurry. This one tries to do both.

## One rule: the CV is one click away

Recruiters have very little time. So no matter what is open (even the game), the CV is always one click away:

- a notification balloon that says **“Recruiter? Open my CV →”**
- a briefcase icon in the system tray
- the Start menu
- a deep link: `#cv` opens it directly

## Built by hand

No framework: plain HTML, CSS and JavaScript modules, with Vite only as the dev server and bundler. The desktop shell loads first; every program is a separate module that is only downloaded when you open it.

The window manager handles dragging, resizing, minimize/maximize, z-order, a taskbar and keyboard shortcuts. The game window keeps a 16:9 ratio and scales by whole numbers when maximized, so the pixel art stays sharp.

## Content lives in JSON

Projects, articles, dashboards and the playlist all come from files in `/data`. A scheduled GitHub Action refreshes the list of repositories from the GitHub API, so the Projects folder stays current on its own.

## Accessible by default

- Every icon and window works with the keyboard (Tab, Enter, Esc)
- Windows are labelled dialogs for screen readers
- Animations respect `prefers-reduced-motion`
- Without JavaScript you still get my name, role, links and CV
