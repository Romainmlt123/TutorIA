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

  it('tient dans le budget même sur une très grande tablette', () => {
    // Environ 19 000 × 20 000 dp à 2 pixels par dp : bien au-delà de ce que le plancher permettait.
    const ratio = renderRatio(19000, 20000, 2);
    expect(ratio).toBeGreaterThan(0);
    // Au budget près : l'arrondi des nombres décimaux peut le dépasser d'un pixel sur dix millions.
    expect(19000 * ratio * 2 * (20000 * ratio * 2)).toBeLessThanOrEqual(20_000_000 * 1.000001);
  });
});
