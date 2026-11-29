import React from 'react';
import {useKit} from './context';

export const Safe: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => {
  const {safe} = useKit();
  return (
    <div style={{position: 'absolute', left: safe.x, top: safe.y, width: safe.w, height: safe.h, ...style}}>
      {children}
    </div>
  );
};

export const Content: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => {
  const {content} = useKit();
  return (
    <div style={{position: 'absolute', left: content.x, top: content.y, width: content.w, height: content.h, ...style}}>
      {children}
    </div>
  );
};

export const Stack: React.FC<{gap: number; row?: boolean; style?: React.CSSProperties; children?: React.ReactNode}> = ({
  gap,
  row = false,
  style,
  children,
}) => (
  <div style={{display: 'flex', flexDirection: row ? 'row' : 'column', gap, ...style}}>
    {children}
  </div>
);
