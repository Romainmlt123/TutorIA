import { renderRatio } from './RegionShadowLayer';

describe('renderRatio', () => {
  it('dessine à pleine résolution un petit SVG', () => {
    expect(renderRatio(500, 500, 2)).toBe(1);
  });

  it('réduit un SVG géant pour tenir dans le budget de pixels', () => {
    // Le cas qui fermait l'app sur le Pixel : environ 6 100 × 6 400 dp à 2,6 pixels par dp.
    const ratio = renderRatio(6080, 6420, 2.6);
    expect(ratio).toBeLessThan(0.3);
    expect(6080 * ratio * 2.6 * (6420 * ratio * 2.6)).toBeLessThanOrEqual(20_000_000);
  });

  it('ne descend jamais sous le plancher de résolution', () => {
    expect(renderRatio(60000, 60000, 3)).toBe(0.15);
  });
});
