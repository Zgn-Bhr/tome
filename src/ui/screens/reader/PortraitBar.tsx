// The bar under the page in portrait (§7.6, artboard ReaderTate): where you
// are, and the buttons that turn pages from the lower side.

import type { Orientation } from '../../../core/models';
import { PORTRAIT_BAR } from '../../../core/reader/orientation';
import { PromptItem } from '../../components/Glyph';
import { C, chakra } from '../../tokens';

export function PortraitBar({ orientation, label }: { orientation: Orientation; label: string }) {
  const left = orientation === 'tate-left';
  return (
    <footer
      className="burnin"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: PORTRAIT_BAR,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 22px',
        background: C.bgFooter,
      }}
    >
      <span style={{ font: chakra(600, 13), letterSpacing: '0.08em', color: C.textMuted }}>
        <span className="label">Portrait</span> · <span style={{ color: C.textPrimary }}>{label}</span>
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <PromptItem p={{ glyphs: [left ? 'L4' : 'R4'], label: 'Next' }} size={13} gap={8} />
        <PromptItem p={{ glyphs: [left ? 'L5' : 'R5'], label: 'Back' }} size={13} gap={8} />
        <PromptItem p={{ glyphs: ['Dpad'], label: 'Page' }} size={13} gap={8} />
        <PromptItem p={{ glyphs: ['View'], label: 'Rotate' }} size={13} gap={8} />
      </div>
    </footer>
  );
}
