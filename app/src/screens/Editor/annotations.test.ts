import {describe, expect, it, vi} from 'vitest';
import {describeMarks, locate, paintMarks, type Mark} from './annotations.ts';

describe('preview annotations', () => {
  it('uses normalized coordinates and clamps drags outside the image', () => {
    const rect = {top: 30, left: 80, width: 100, height: 400};
    expect(locate(rect, 100, 130)).toEqual({x: .2, y: .25});
    expect(locate(rect, 190, -50)).toEqual({x: 1, y: 0});
  });
  it('sends pin, box and arrow direction in the same order as the image', () => {
    const from = {x: .75, y: .4}, to = {x: .1, y: .3};
    const marks: Mark[] = [{kind: 'pin', from}, {kind: 'box', from, to}, {kind: 'arrow', from, to}];
    const text = describeMarks(marks);
    expect(text).toContain('1. Ghim (75.00%, 40.00%)');
    expect(text).toContain('2. Khung (75.00%, 40.00%) → (10.00%, 30.00%)');
    expect(text).toContain('3. Mũi tên (75.00%, 40.00%) → (10.00%, 30.00%)');
    const ctx = {drawImage: vi.fn(), arc: vi.fn(), fillText: vi.fn(), rect: vi.fn(), beginPath: vi.fn(),
      stroke: vi.fn(), fill: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn()};
    const source = {width: 200, height: 400} as ImageBitmap;
    paintMarks({getContext: () => ctx} as unknown as HTMLCanvasElement, source, marks);
    expect(ctx.drawImage).toHaveBeenCalledWith(source, 0, 0);
    expect(ctx.fillText).toHaveBeenCalledWith('1', 150, 160);
    expect(ctx.rect).toHaveBeenCalledWith(150, 160, -130, -40);
    expect(ctx.lineTo).toHaveBeenNthCalledWith(1, 20, 120);
  });
});
