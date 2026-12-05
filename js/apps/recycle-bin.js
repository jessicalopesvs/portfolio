/**
 * Recycle Bin — easter egg. Files come from data/recycle-bin.json:
 *  - type "txt": opens in a read-only notepad window
 *  - anything else: shows its `message` in an error box
 */
import { h, fetchJSON } from '../utils.js';
import { createExplorer, fileItem, group } from '../lib/explorer.js';

const ICONS = { txt: 'assets/icons/txt.svg', exe: 'assets/icons/exe.svg', zip: 'assets/icons/zip.svg' };

export async function open({ wm, app }) {
  const data = await fetchJSON('data/recycle-bin.json');
  const files = data.files ?? [];
  const ex = createExplorer({ address: 'Recycle Bin', addressIcon: app.icon });

  const openFile = (f) => {
    if (f.type === 'txt') {
      wm.create({
        id: `notepad-${f.name}`,
        title: `${f.name} - Notepad`,
        icon: ICONS.txt,
        width: 520,
        height: 400,
        content: h('div', { class: 'notepad' },
          h('pre', { class: 'notepad-text', tabindex: '0' }, f.content ?? '')),
      });
    } else {
      wm.messageBox({ title: f.name, icon: f.icon ?? 'error', message: f.message ?? 'This file cannot be opened.' });
    }
  };

  ex.setPane([
    {
      title: 'Recycle Bin tasks',
      links: [
        {
          label: 'Empty the Recycle Bin',
          icon: app.icon,
          onClick: () => wm.messageBox({
            title: 'Confirm', icon: 'warning',
            message: data.emptyMessage ?? 'These files are load-bearing. They stay.',
          }),
        },
        {
          label: 'Restore all items',
          onClick: () => wm.messageBox({
            title: 'Restore', icon: 'info',
            message: data.restoreMessage ?? 'Some things are better left in the bin.',
          }),
        },
      ],
    },
  ]);
  ex.setContent(group(null, files.map((f) => fileItem({
    iconSrc: ICONS[f.type] ?? ICONS.txt,
    title: f.name,
    sub: [f.size, f.deleted && `Deleted ${f.deleted}`].filter(Boolean).join(' · '),
    onOpen: () => openFile(f),
  }))));
  ex.setStatus(`${files.length} object(s)`);

  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content: ex.root,
    width: app.width ?? 620, height: app.height ?? 400,
  });
}
