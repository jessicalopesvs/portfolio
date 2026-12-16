---
title: "Why my portfolio is a desktop from the 2000s"
date: 2026-12-04
summary: "A playful shell with a serious rule: the CV is never more than one click away."
tags: [frontend, accessibility, javascript]
cover: ../../assets/print_desktop.png
---

As a millennial watching Y2K trends come back, I feel deeply nostalgic. I'm happy to leave the low-rise jeans and bandanas to Gen Z. I just wanted to go back to the feeling of turning on my computer, putting some songs on and playing my favorite games. Some recruiters are fellow millennials, so I hope this site brings back that feeling for them too.

![The portfolio desktop: green hills, blue sky, program icons and the game window open](../../assets/print_desktop.png)

*The desktop, with “Help Jessica Get a Job” open*

A portfolio has two jobs: show personality, and get out of the way of someone in a hurry. This one tries to do both.

## One rule: the CV is one click away

Recruiters have very little time. So no matter what is open (even the game), the CV is always one click away:

- a notification balloon that says **“Recruiter? Open my CV →”**
- a briefcase icon in the system tray
- the Start menu (okay, that one is two clicks)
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
- Without JavaScript you still get my name, role and links

## Analytics, with permission

I wanted to learn what works on this site and what doesn't, so I added Google Analytics. With GDPR in mind, I also built a consent window, styled as an early-2000s setup wizard. Analytics only loads if you accept, and you can change your mind at any time from the Start menu.

![The Privacy Setup wizard over a greyed-out desktop, with Decline and Accept buttons](../../assets/concent_window.png)

*The consent window, dressed up as a setup wizard*

## What comes next

- More regular blog posts
- Dashboards and data analytics projects
- Game updates
- New wallpapers to choose from
