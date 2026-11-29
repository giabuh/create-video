import React from 'react';
import {fitFontSize, useFontsLoaded} from '../fit';
import {fontFamily} from '../fonts';
import {useKit} from './context';

export type AuditRole = 'caption' | 'cta' | 'logo' | 'decorative' | 'credit';

export const auditRole = (r: AuditRole): {'data-audit-role': AuditRole} => ({'data-audit-role': r});

// Be Vietnam Pro's glyph box is ~1.28em; pad top/bottom when lineHeight is tighter so diacritics stay inside the box.
const GLYPH_EM = 1.28;

export const FitText: React.FC<{
  text: string;
  width: number;
  height: number;
  max: number;
  weight?: number | string;
  family?: string;
  lineHeight?: number;
  wrap?: boolean;
  role?: AuditRole;
  style?: React.CSSProperties;
}> = ({text, width, height, max, weight = 800, family = fontFamily, lineHeight = GLYPH_EM, wrap = true, role, style}) => {
  const {floor} = useKit();
  const loaded = useFontsLoaded();
  const minSize = Math.ceil(floor);
  const maxSize = Math.max(max, minSize);
  const padY = Math.max(0, (GLYPH_EM - lineHeight) / 2);
  const size = loaded
    ? fitFontSize({text, maxSize, minSize, width, height, weight, family, lineHeight, wrap, padY})
    : minSize;
  const padPx = Math.ceil(padY * size);

  return (
    <div
      {...(role ? auditRole(role) : {})}
      style={{
        width,
        height,
        paddingTop: padPx || undefined,
        paddingBottom: padPx || undefined,
        fontFamily: family,
        fontWeight: weight,
        fontSize: size,
        lineHeight,
        whiteSpace: wrap ? 'pre-line' : 'nowrap',
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {text}
    </div>
  );
};
