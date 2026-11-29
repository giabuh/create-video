export type AuditRole = 'caption' | 'cta' | 'logo' | 'decorative' | 'credit';

export type AuditBlock = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  opacity: number;
  clipped: boolean;
  role?: AuditRole;
  creditFor?: string;
};

export type AuditMedia = {
  src: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
};

export type AuditFrame = {
  frame: number;
  blocks: AuditBlock[];
  media: AuditMedia[];
};

const VALID_ROLES = new Set<string>(['caption', 'cta', 'logo', 'decorative', 'credit']);
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
const SVG_NS = 'http://www.w3.org/2000/svg';

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function isHidden(el: Element, root: HTMLElement): boolean {
  const cs = getComputedStyle(el);
  if (cs.visibility !== 'visible') return true;
  let cur: Element | null = el;
  while (cur) {
    if (getComputedStyle(cur).display === 'none') return true;
    if (cur === root) break;
    cur = cur.parentElement;
  }
  return false;
}

function effectiveOpacity(el: Element, root: HTMLElement): number {
  let op = 1;
  let cur: Element | null = el;
  while (cur) {
    op *= parseFloat(getComputedStyle(cur).opacity || '1');
    if (cur === root) break;
    cur = cur.parentElement;
  }
  return r3(op);
}

function scaleYFromTransform(transform: string): number {
  if (!transform || transform === 'none') return 1;
  if (transform.startsWith('matrix3d(')) {
    const m = transform.slice(9, -1).split(',').map(Number);
    if (m.length === 16) return Math.hypot(m[4], m[5], m[6]) || 1;
  } else if (transform.startsWith('matrix(')) {
    const m = transform.slice(7, -1).split(',').map(Number);
    if (m.length === 6) return Math.hypot(m[2], m[3]) || 1;
  }
  return 1;
}

function cumulativeScaleY(el: Element, root: HTMLElement): number {
  let scale = 1;
  let cur: Element | null = el;
  while (cur && cur !== root) {
    scale *= scaleYFromTransform(getComputedStyle(cur).transform);
    cur = cur.parentElement;
  }
  return scale;
}

function nearestAttr(el: Element, root: HTMLElement, attr: string): string | null {
  let cur: Element | null = el;
  while (cur) {
    const v = cur.getAttribute(attr);
    if (v !== null) return v;
    if (cur === root) break;
    cur = cur.parentElement;
  }
  return null;
}

function blockAncestor(parent: Element, root: HTMLElement): Element {
  if (parent.namespaceURI === SVG_NS) {
    return parent.closest('text') ?? parent;
  }
  let cur: Element | null = parent;
  while (cur && cur !== root) {
    const d = getComputedStyle(cur).display;
    if (!d.startsWith('inline')) return cur;
    cur = cur.parentElement;
  }
  return root;
}

function isClipped(
  blockEl: Element,
  rawL: number,
  rawT: number,
  rawR: number,
  rawB: number,
  root: HTMLElement,
): boolean {
  if (blockEl instanceof HTMLElement) {
    const cs = getComputedStyle(blockEl);
    const rect = blockEl.getBoundingClientRect();
    const clipX = cs.overflowX !== 'visible';
    const clipY = cs.overflowY !== 'visible';
    const sizedX = blockEl.style.width !== '' || blockEl.style.maxWidth !== '';
    const sizedY = blockEl.style.height !== '' || blockEl.style.maxHeight !== '';
    const overScrollX = blockEl.clientWidth > 0 && blockEl.scrollWidth > blockEl.clientWidth + 1;
    const overScrollY = blockEl.clientHeight > 0 && blockEl.scrollHeight > blockEl.clientHeight + 1;
    const overRectX = rawL < rect.left - 1 || rawR > rect.right + 1;
    const overRectY = rawT < rect.top - 1 || rawB > rect.bottom + 1;
    if (clipX && (overScrollX || overRectX)) return true;
    if (clipY && (overScrollY || overRectY)) return true;
    if (!clipX && sizedX && overScrollX && overRectX) return true;
    if (!clipY && sizedY && overScrollY && overRectY) return true;
  }
  let anc: Element | null = blockEl.parentElement;
  while (anc && anc !== root) {
    const cs = getComputedStyle(anc);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const rect = anc.getBoundingClientRect();
      if (cs.overflowX !== 'visible' && (rawL < rect.left - 1 || rawR > rect.right + 1)) return true;
      if (cs.overflowY !== 'visible' && (rawT < rect.top - 1 || rawB > rect.bottom + 1)) return true;
    }
    anc = anc.parentElement;
  }
  return false;
}

export function measureFrame(root: HTMLElement, frame: number): AuditFrame {
  const rootRect = root.getBoundingClientRect();
  const canvasW = root.offsetWidth || rootRect.width;
  const canvasH = root.offsetHeight || rootRect.height;
  const sx = canvasW > 0 ? rootRect.width / canvasW : 1;
  const sy = canvasH > 0 ? rootRect.height / canvasH : 1;

  const grouped = new Map<Element, Text[]>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const tn = node as Text;
    if (!tn.nodeValue || !tn.nodeValue.trim()) continue;
    const parent = tn.parentElement;
    if (!parent || SKIP_TAGS.has(parent.tagName) || parent.closest('[data-audit-probe]')) continue;
    if (isHidden(parent, root)) continue;
    const blk = blockAncestor(parent, root);
    let list = grouped.get(blk);
    if (!list) {
      list = [];
      grouped.set(blk, list);
    }
    list.push(tn);
  }

  const blocks: AuditBlock[] = [];
  const reportedEls = new Set<Element>();

  for (const [blockEl, textNodes] of grouped) {
    const rawText = blockEl instanceof HTMLElement ? blockEl.innerText : (blockEl.textContent ?? '');
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!text) continue;

    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    let maxFontSize = 0;

    for (const tn of textNodes) {
      const val = tn.nodeValue ?? '';
      const start = val.search(/\S/);
      const end = val.trimEnd().length;
      if (start < 0 || end <= start) continue;
      const range = document.createRange();
      range.setStart(tn, start);
      range.setEnd(tn, end);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (rect.left < minL) minL = rect.left;
        if (rect.top < minT) minT = rect.top;
        if (rect.right > maxR) maxR = rect.right;
        if (rect.bottom > maxB) maxB = rect.bottom;
      }
      const runEl = tn.parentElement;
      if (runEl) {
        const fs = parseFloat(getComputedStyle(runEl).fontSize || '0') * cumulativeScaleY(runEl, root);
        if (fs > maxFontSize) maxFontSize = fs;
      }
    }

    if (!Number.isFinite(minL)) continue;
    const x = r1((minL - rootRect.left) / sx);
    const y = r1((minT - rootRect.top) / sy);
    const w = r1((maxR - minL) / sx);
    const h = r1((maxB - minT) / sy);
    if (w <= 0 || h <= 0) continue;

    const rawRole = nearestAttr(blockEl, root, 'data-audit-role');
    const role = rawRole && VALID_ROLES.has(rawRole) ? (rawRole as AuditRole) : undefined;
    const creditFor = nearestAttr(blockEl, root, 'data-credit-for') ?? undefined;

    const block: AuditBlock = {
      text,
      x,
      y,
      w,
      h,
      fontSize: r1(maxFontSize),
      opacity: effectiveOpacity(blockEl, root),
      clipped: isClipped(blockEl, minL, minT, maxR, maxB, root),
    };
    if (role) block.role = role;
    if (creditFor) block.creditFor = creditFor;
    blocks.push(block);
    reportedEls.add(blockEl);
  }

  // Elements tagged cta or logo that hold no text
  for (const el of Array.from(root.querySelectorAll('[data-audit-role="cta"], [data-audit-role="logo"]'))) {
    if (el.closest('[data-audit-probe]') || isHidden(el, root)) continue;
    let hasReported = false;
    for (const rep of reportedEls) {
      if (rep === el || el.contains(rep)) {
        hasReported = true;
        break;
      }
    }
    if (hasReported) continue;
    const rect = el.getBoundingClientRect();
    const x = r1((rect.left - rootRect.left) / sx);
    const y = r1((rect.top - rootRect.top) / sy);
    const w = r1(rect.width / sx);
    const h = r1(rect.height / sy);
    if (w <= 0 || h <= 0) continue;
    const role = el.getAttribute('data-audit-role') as 'cta' | 'logo';
    blocks.push({
      text: '',
      x,
      y,
      w,
      h,
      fontSize: 0,
      opacity: effectiveOpacity(el, root),
      clipped: false,
      role,
    });
  }

  // Visible media covering at least 10% of the canvas
  const media: AuditMedia[] = [];
  const minArea = 0.1 * canvasW * canvasH;
  for (const m of Array.from(root.querySelectorAll('img, video, canvas'))) {
    if (m.closest('[data-audit-probe]') || isHidden(m, root)) continue;
    const rect = m.getBoundingClientRect();
    const x = r1((rect.left - rootRect.left) / sx);
    const y = r1((rect.top - rootRect.top) / sy);
    const w = r1(rect.width / sx);
    const h = r1(rect.height / sy);
    const ix = Math.max(0, Math.min(x + w, canvasW) - Math.max(x, 0));
    const iy = Math.max(0, Math.min(y + h, canvasH) - Math.max(y, 0));
    if (ix * iy < minArea) continue;
    media.push({
      src: nearestAttr(m, root, 'data-media-src'),
      x,
      y,
      w,
      h,
      opacity: effectiveOpacity(m, root),
    });
  }

  return {frame, blocks, media};
}
