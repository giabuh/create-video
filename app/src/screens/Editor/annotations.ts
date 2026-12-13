export type Point = {x: number; y: number};
export type Mark = {kind: 'pin'; from: Point} | {kind: 'box' | 'arrow'; from: Point; to: Point};

export function locate(rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, clientX: number, clientY: number): Point {
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000;
  return {x: clamp((clientX - rect.left) / rect.width), y: clamp((clientY - rect.top) / rect.height)};
}

export function describeMarks(marks: Mark[]): string {
  if (!marks.length) return '';
  const name = {pin: 'Ghim', box: 'Khung', arrow: 'Mũi tên'};
  const point = ({x, y}: Point) => `(${(x * 100).toFixed(2)}%, ${(y * 100).toFixed(2)}%)`;
  return 'Toạ độ (x, y) tính từ góc trên trái. ' + marks.map((mark, i) =>
    `${i + 1}. ${name[mark.kind]} ${point(mark.from)}${mark.kind === 'pin' ? '' : ' → ' + point(mark.to)}`).join(' · ');
}

export function paintMarks(canvas: HTMLCanvasElement, source: ImageBitmap, marks: Mark[]) {
  const ctx = canvas.getContext('2d')!;
  const {width, height} = source;
  const unit = Math.min(width, height) / 300;
  ctx.drawImage(source, 0, 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [index, mark] of marks.entries()) {
    const x = mark.from.x * width, y = mark.from.y * height;
    ctx.beginPath();
    if (mark.kind === 'pin') {
      ctx.arc(x, y, 12 * unit, 0, 2 * Math.PI);
      ctx.fillStyle = '#382960';
      ctx.fill();
      ctx.font = `bold ${13 * unit}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'white';
      ctx.fillText(String(index + 1), x, y);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
      continue;
    }
    const tx = mark.to.x * width, ty = mark.to.y * height;
    if (mark.kind === 'box') ctx.rect(x, y, tx - x, ty - y);
    else {
      const angle = Math.atan2(ty - y, tx - x);
      const length = Math.min(16 * unit, Math.hypot(tx - x, ty - y) * 0.5);
      ctx.moveTo(x, y);
      ctx.lineTo(tx, ty);
      for (const delta of [-0.5, 0.5]) {
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - length * Math.cos(angle + delta), ty - length * Math.sin(angle + delta));
      }
    }
    ctx.strokeStyle = '#231a3d';
    ctx.lineWidth = 5 * unit;
    ctx.stroke();
    ctx.strokeStyle = '#ffd047';
    ctx.lineWidth = 3 * unit;
    ctx.stroke();
  }
}
