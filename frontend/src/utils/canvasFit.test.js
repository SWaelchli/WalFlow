import { describe, it, expect, vi, afterEach } from 'vitest';
import { unionRects, sameViewport, fitWhenDrawn } from './canvasFit';

const rect = (left, top, right, bottom) => ({ left, top, right, bottom });

describe('unionRects', () => {
  it.each([
    ['no rectangles', [], null],
    ['only empty rectangles', [rect(5, 5, 5, 5), rect(0, 0, 0, 0)], null],
    ['null entries are skipped', [null, undefined], null],
    ['a single rectangle', [rect(1, 2, 3, 4)], rect(1, 2, 3, 4)],
    ['an empty rectangle does not stretch the box', [rect(10, 10, 20, 20), rect(0, 0, 0, 0)], rect(10, 10, 20, 20)],
    ['a zero-width but tall rectangle counts', [rect(5, 0, 5, 10)], rect(5, 0, 5, 10)],
    ['a zero-height but wide rectangle counts', [rect(0, 5, 10, 5)], rect(0, 5, 10, 5)],
    ['disjoint rectangles span the gap', [rect(0, 0, 10, 10), rect(50, 60, 70, 80)], rect(0, 0, 70, 80)],
    ['a contained rectangle changes nothing', [rect(0, 0, 100, 100), rect(10, 10, 20, 20)], rect(0, 0, 100, 100)],
    ['negative coordinates', [rect(-30, -20, -10, -5), rect(5, 5, 15, 15)], rect(-30, -20, 15, 15)],
  ])('%s', (_name, rects, expected) => {
    expect(unionRects(rects)).toEqual(expected);
  });

  it('does not depend on the order of the rectangles', () => {
    const a = rect(0, 0, 10, 10);
    const b = rect(-5, 20, 8, 40);
    const c = rect(30, -9, 31, 2);
    expect(unionRects([a, b, c])).toEqual(unionRects([c, a, b]));
  });
});

describe('sameViewport', () => {
  const base = { x: 100, y: 50, zoom: 1 };

  it.each([
    ['identical', base, { ...base }, true],
    ['sub-pixel pan', base, { x: 100.9, y: 49.5, zoom: 1 }, true],
    ['pan of a pixel in x', base, { x: 101, y: 50, zoom: 1 }, false],
    ['pan of a pixel in y', base, { x: 100, y: 49, zoom: 1 }, false],
    ['tiny zoom drift', base, { x: 100, y: 50, zoom: 1.0005 }, true],
    ['visible zoom change', base, { x: 100, y: 50, zoom: 1.01 }, false],
    ['first is null', null, base, false],
    ['second is null', base, null, false],
    ['both null', null, null, false],
    ['undefined', undefined, base, false],
  ])('%s', (_name, a, b, expected) => {
    expect(sameViewport(a, b)).toBe(expected);
  });
});

describe('fitWhenDrawn at the frame limit', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  // One drawn node in a pane. `nodeRect(call)` and `childRect(call)` give the rectangles per measurement, so a test
  // can keep the node box steady while the content measured in full keeps moving, or the other way round.
  function setup({ nodeRect, childRect }) {
    document.body.innerHTML = '<div class="react-flow"><div class="react-flow__viewport"><div class="react-flow__node" data-id="n1"><span></span></div></div></div>';
    const pane = document.querySelector('.react-flow');
    Object.defineProperty(pane, 'clientWidth', { value: 800 });
    Object.defineProperty(pane, 'clientHeight', { value: 600 });
    const node = document.querySelector('.react-flow__node');
    let nodeCalls = 0;
    let childCalls = 0;
    const box = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
    node.getBoundingClientRect = () => nodeRect(nodeCalls++, box);
    node.querySelector('span').getBoundingClientRect = () => childRect(childCalls++, box);
    document.querySelector('.react-flow__viewport').getBoundingClientRect = () => box(0, 0, 800, 600);
    const queue = [];
    vi.stubGlobal('requestAnimationFrame', (cb) => { queue.push(cb); return queue.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const run = () => { let frames = 0; while (queue.length && frames < 1000) { queue.shift()(); frames += 1; } return frames; };
    const instance = { getZoom: () => 1, setViewport: vi.fn() };
    return { instance, run };
  }

  it('fits when the signal is steady but the full measurement never confirms', () => {
    const { instance, run } = setup({
      nodeRect: (_n, box) => box(10, 10, 100, 50),
      childRect: (n, box) => box(10, 10, 200 + n, 20),         // content keeps growing between measurements
    });
    const onFit = vi.fn();
    fitWhenDrawn(instance, ['n1'], { onFit });
    expect(run()).toBe(300);
    expect(instance.setViewport).toHaveBeenCalledTimes(1);
    expect(onFit).toHaveBeenCalledTimes(1);
  });

  it('fits the drawn nodes when the signal never settles', () => {
    const { instance, run } = setup({
      nodeRect: (n, box) => box(10 + n, 10, 100, 50),          // node box moves on every frame
      childRect: (_n, box) => box(10, 10, 20, 20),
    });
    fitWhenDrawn(instance, ['n1'], {});
    expect(run()).toBe(300);
    expect(instance.setViewport).toHaveBeenCalledTimes(1);
  });

  it('does not fit while the expected nodes are not on the canvas', () => {
    const { instance, run } = setup({ nodeRect: (_n, box) => box(10, 10, 100, 50), childRect: (_n, box) => box(10, 10, 20, 20) });
    fitWhenDrawn(instance, ['n1', 'missing'], {});
    run();
    expect(instance.setViewport).not.toHaveBeenCalled();
  });
});
