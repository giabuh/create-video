import React from 'react';
import {AbsoluteFill} from 'remotion';
import {fontFamily} from '../../fonts';
import {choice, z, type MotionProps} from '../../motion/schema';

export const CasesSchema = z.object({
  case: choice('Trường hợp', ['overflow', 'words', 'faded', 'small', 'roles', 'edge'], 'overflow'),
});

const base: React.CSSProperties = {
  fontFamily,
  color: '#FFFFFF',
  fontWeight: 700,
};

export const Cases: React.FC<MotionProps<typeof CasesSchema>> = ({case: kind}) => {
  if (kind === 'overflow') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div
          style={{
            ...base,
            position: 'absolute',
            left: 100,
            top: 300,
            width: 300,
            height: 60,
            overflow: 'hidden',
            fontSize: 40,
            lineHeight: 1.25,
          }}
        >
          Đây là một câu tiếng Việt rất dài chắc chắn sẽ tràn khỏi khung ba trăm nhân sáu mươi pixel
        </div>
      </AbsoluteFill>
    );
  }

  if (kind === 'words') {
    const words = 'Mỗi từ một nhịp bật lên'.split(' ');
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div
          style={{
            ...base,
            position: 'absolute',
            left: 80,
            top: 500,
            width: 820,
            fontSize: 56,
            lineHeight: 1.3,
          }}
        >
          {words.map((w, i) => (
            <React.Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span style={{display: 'inline-block', transform: 'scale(1.1)', marginRight: 8}}>{w}</span>
            </React.Fragment>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  if (kind === 'faded') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div style={{...base, position: 'absolute', left: 100, top: 400, fontSize: 52, opacity: 0.3}}>
          Chữ mờ dưới ngưỡng
        </div>
      </AbsoluteFill>
    );
  }

  if (kind === 'small') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div style={{...base, position: 'absolute', left: 100, top: 400, fontSize: 20, lineHeight: 1.2}}>
          Chữ nhỏ hai mươi pixel
        </div>
      </AbsoluteFill>
    );
  }

  if (kind === 'roles') {
    return (
      <AbsoluteFill style={{background: '#0B1530'}}>
        <div data-audit-role="caption" style={{...base, position: 'absolute', left: 80, top: 240, fontSize: 40}}>
          Phụ đề thử nghiệm
        </div>
        <div data-audit-role="cta" style={{...base, position: 'absolute', left: 80, top: 420, fontSize: 44}}>
          Đăng ký ngay
        </div>
        <div data-audit-role="logo" style={{...base, position: 'absolute', left: 80, top: 600, fontSize: 40}}>
          THƯƠNG HIỆU
        </div>
        <div data-audit-role="decorative" style={{...base, position: 'absolute', left: 80, top: 780, fontSize: 80}}>
          01
        </div>
        <div
          data-audit-role="credit"
          data-credit-for="a.jpg"
          style={{...base, position: 'absolute', left: 80, top: 980, fontSize: 30}}
        >
          Ảnh: Tác giả · CC BY 4.0
        </div>
      </AbsoluteFill>
    );
  }

  // edge: text rectangle ends at x = 1070
  return (
    <AbsoluteFill style={{background: '#0B1530'}}>
      <div
        style={{
          ...base,
          position: 'absolute',
          top: 500,
          right: 10,
          fontSize: 48,
          lineHeight: 1.2,
          textAlign: 'right',
          whiteSpace: 'nowrap',
        }}
      >
        Chạm sát mép phải
      </div>
    </AbsoluteFill>
  );
};
