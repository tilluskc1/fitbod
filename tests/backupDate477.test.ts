import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { lastBackupLine } from '../src/lib/backup.ts';

// #477: the normal "Back up now" sheet (Settings, Progress) showed the workout count but never when
// the last backup happened, so there was no way to check that without opening Start over's destructive
// flow. BackupSheet now takes the same `lastBackupAt` StartOverSheet already has, rendered through the
// same lastBackupLine() helper — no new date formatting.
const plain = (html: string) => html.replace(/&#x27;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('#477: BackupSheet renders lastBackupAt through lastBackupLine(), reusing the helper verbatim', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { BackupSheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    const noop = () => {};
    const onBackup = async () => ({ ok: true, message: null });
    const render = (lastBackupAt?: string) =>
      plain(renderToStaticMarkup(createElement(BackupSheet, { workouts: 3, lastBackupAt, onBackup, onClose: noop })));

    const withDate = render('2026-11-02T10:00:00.000Z');
    assert.match(withDate, new RegExp(lastBackupLine('2026-11-02T10:00:00.000Z').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

    const never = render(undefined);
    assert.match(never, new RegExp(lastBackupLine(undefined)));
    assert.match(never, /Last backup: never/);
  } finally {
    await server.close();
  }
});
