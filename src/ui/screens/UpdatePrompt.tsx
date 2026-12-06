// The update pop-up (owner's request). When a check finds a new version, Tome
// asks once per version per launch: never over the reader or another overlay
// (App waits until those close). A installs it right here, with the download
// shown, then offers a restart; B leaves it for later, and Settings → Software
// update still has it.

import { useEffect, type ReactNode } from 'react';
import { formatMegabytes } from '../../core/update';
import { downloadUpdate, restartToUpdate } from '../actions';
import { Bar } from '../components/Game';
import { Dialog } from '../components/Overlay';
import { useInput } from '../input/InputProvider';
import { useApp } from '../store';
import { C, chakra } from '../tokens';

export function UpdatePrompt({ onClose }: { onClose: () => void }) {
  const u = useApp((s) => s.update);
  const version = useApp((s) => s.env?.version ?? '');

  // Nothing left to show (checked again from Settings, say): close.
  const shown = u.kind === 'available' || u.kind === 'downloading' || u.kind === 'ready' || (u.kind === 'error' && !!u.version);
  useEffect(() => {
    if (!shown) onClose();
  }, [shown, onClose]);

  useInput({
    context: 'overlay',
    onAction: (e) => {
      if (e.action === 'back') return onClose();
      if (e.action !== 'confirm') return;
      if (u.kind === 'available' || u.kind === 'error') downloadUpdate();
      else if (u.kind === 'ready') restartToUpdate();
    },
  });

  if (u.kind === 'available') {
    return (
      <Dialog
        title="Update available"
        width={540}
        prompts={[
          { glyphs: ['A'], label: 'Install now' },
          { glyphs: ['B'], label: 'Later' },
        ]}
      >
        <Version v={u.version} sub={u.title} />
        <Note>
          {formatMegabytes(u.size)} download · you have {version}. Your books, progress and settings stay as they are.
        </Note>
      </Dialog>
    );
  }
  if (u.kind === 'downloading') {
    const f = u.size > 0 ? u.received / u.size : 0;
    return (
      <Dialog title="Downloading update" width={540} prompts={[{ glyphs: ['B'], label: 'Hide' }]}>
        <Version v={u.version} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Bar fraction={f} color={C.cyan} height={8} />
          <span style={{ fontSize: 13, color: C.textDim }}>
            {Math.floor(f * 100)}% · {formatMegabytes(u.received)} of {formatMegabytes(u.size)}
          </span>
        </div>
        <Note>Hide it and keep reading: it installs itself when done.</Note>
      </Dialog>
    );
  }
  if (u.kind === 'ready') {
    return (
      <Dialog
        title="Update installed"
        width={540}
        prompts={[
          { glyphs: ['A'], label: 'Restart now' },
          { glyphs: ['B'], label: 'Later' },
        ]}
      >
        <Version v={u.version} />
        <Note>Restart to use it now, or it starts the next time you open Tome.</Note>
      </Dialog>
    );
  }
  if (u.kind === 'error' && u.version) {
    return (
      <Dialog
        title="Update failed"
        width={540}
        prompts={[
          { glyphs: ['A'], label: 'Try again' },
          { glyphs: ['B'], label: 'Close' },
        ]}
      >
        <Version v={u.version} />
        <Note>{u.message}</Note>
      </Dialog>
    );
  }
  return null;
}

function Version({ v, sub }: { v: string; sub?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ font: chakra(700, 26), color: C.textPrimary }}>Tome {v}</span>
      {sub ? <span style={{ fontSize: 15, color: C.textSecondary }}>{sub}</span> : null}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <span style={{ fontSize: 14, lineHeight: 1.45, color: C.textMuted }}>{children}</span>;
}
