import React, {useEffect, useRef, useState} from 'react';
import {continueRender, delayRender, useCurrentFrame} from 'remotion';
import {fontsReady} from '../fonts';
import {measureFrame} from './measure';

const ProbeInner: React.FC<{frame: number}> = ({frame}) => {
  const markerRef = useRef<HTMLDivElement>(null);
  const [handle] = useState(() => delayRender(`audit-probe-${frame}`));

  useEffect(() => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        continueRender(handle);
      }
    };
    (async () => {
      try {
        await fontsReady;
        if (typeof document !== 'undefined' && document.fonts) {
          await document.fonts.ready;
        }
        await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        if (done) return;
        const root = markerRef.current?.parentElement ?? document.body;
        const measured = measureFrame(root, frame);
        console.log('__AUDIT__' + JSON.stringify(measured));
      } finally {
        finish();
      }
    })();
    return finish;
  }, [frame, handle]);

  return <div ref={markerRef} data-audit-probe="" style={{display: 'none'}} />;
};

export const AuditProbe: React.FC = () => {
  const frame = useCurrentFrame();
  return <ProbeInner key={frame} frame={frame} />;
};
