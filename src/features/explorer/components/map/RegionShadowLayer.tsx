import { Fragment, useMemo } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { explorerArt } from '@/theme/explorerArt';

import { worldToImagePx } from '../../logic/mapProjection';
import {
  regionShadowSet,
  type RegionPoint,
  type RegionShadow,
} from '../../stylized3d/regionShadows';
import type { MapTiles } from '../../tiles';

/**
 * Le SVG est une image de la taille de la carte et de ses îles voisines : sur Android, il occupe de
 * la mémoire à raison de ses pixels (environ 260 millions, soit 1 Go, à pleine résolution : l'app se
 * fermait). Il est donc dessiné à une résolution réglée d'après sa taille, pour tenir dans un budget
 * de pixels, puis agrandi : des ombres et des contours doux n'y perdent presque rien.
 */
const BUDGET_PIXELS = 20_000_000;

/** Part de la résolution de l'écran à laquelle dessiner un SVG de `width` × `height` dp. */
export function renderRatio(width: number, height: number, density: number): number {
  const pixels = width * height * density * density;
  if (pixels <= BUDGET_PIXELS) return 1;
  // Aucun plancher : sur un très grand écran, le budget prime sur la netteté d'une ombre.
  return Math.sqrt(BUDGET_PIXELS / pixels);
}

const EMPTY_LAND: readonly RegionPoint[] = [];
const EMPTY_SHADOWS: readonly RegionShadow[] = [];

function imagePoint(tiles: MapTiles, [x, z]: RegionPoint) {
  return worldToImagePx(tiles, x, z);
}

function pathFor(tiles: MapTiles, polygon: readonly RegionPoint[], margin: number) {
  return (
    polygon
      .map((coordinates, index) => {
        const point = imagePoint(tiles, coordinates);
        return `${index === 0 ? 'M' : 'L'}${point.x + margin},${point.y + margin}`;
      })
      .join(' ') + ' Z'
  );
}

function ShadowOutline({
  shadow,
  tiles,
  margin,
  fill,
}: {
  shadow: RegionShadow;
  tiles: MapTiles;
  margin: number;
  fill: string | 'none';
}) {
  const path = pathFor(tiles, shadow.polygon, margin);
  return (
    <Fragment key={shadow.id}>
      <Path
        d={path}
        fill="none"
        stroke={explorerArt.regionShadow.glow}
        strokeLinejoin="round"
        strokeWidth={explorerArt.regionShadow.glowWidth}
      />
      <Path
        d={path}
        testID={fill === 'none' ? `explorer-region-outline-${shadow.id}` : 'explorer-region-islet'}
        fill={fill === 'none' ? 'none' : explorerArt.regionShadow.fill}
        stroke={explorerArt.regionShadow.outline}
        strokeLinejoin="round"
        strokeWidth={explorerArt.regionShadow.outlineWidth}
      />
    </Fragment>
  );
}

export function RegionShadowLayer({ tiles, scale }: { tiles: MapTiles; scale: number }) {
  const set = regionShadowSet(tiles.regionId);
  const land = set?.land ?? EMPTY_LAND;
  const shadows = set?.shadows ?? EMPTY_SHADOWS;
  const points = useMemo(
    () => [
      ...land.map((coordinates) => imagePoint(tiles, coordinates)),
      ...shadows.flatMap((shadow) =>
        shadow.polygon.map((coordinates) => imagePoint(tiles, coordinates)),
      ),
    ],
    [land, shadows, tiles],
  );
  const margin =
    Math.ceil(
      points.reduce(
        (extent, point) =>
          Math.max(extent, -point.x, point.x - tiles.width, -point.y, point.y - tiles.height),
        0,
      ) + explorerArt.regionShadow.glowWidth,
    ) || explorerArt.regionShadow.glowWidth;
  const widthDp = (tiles.width + margin * 2) * scale;
  const heightDp = (tiles.height + margin * 2) * scale;
  const ratio = renderRatio(widthDp, heightDp, PixelRatio.get());

  if (!land.length && !shadows.length) return null;
  const landPath = pathFor(tiles, land, margin);
  const neighbors = shadows.filter((shadow) => shadow.id !== 'maths-algo');
  const islets = shadows.filter((shadow) => shadow.id === 'maths-algo');

  return (
    <Svg
      testID="explorer-region-shadows"
      pointerEvents="none"
      width={widthDp * ratio}
      height={heightDp * ratio}
      viewBox={`0 0 ${tiles.width + margin * 2} ${tiles.height + margin * 2}`}
      style={[
        styles.shadows,
        {
          left: -margin * scale,
          top: -margin * scale,
          transform: [{ scale: 1 / ratio }],
        },
      ]}>
      {land.length ? (
        <>
          <Path
            testID="explorer-region-land"
            d={landPath}
            fill={explorerArt.regionShadow.fill}
            stroke={explorerArt.regionShadow.glow}
            strokeLinejoin="round"
            strokeWidth={explorerArt.regionShadow.glowWidth}
          />
          <Path
            d={landPath}
            fill="none"
            stroke={explorerArt.regionShadow.outline}
            strokeLinejoin="round"
            strokeWidth={explorerArt.regionShadow.outlineWidth}
          />
        </>
      ) : null}
      {neighbors.map((shadow) => (
        <ShadowOutline key={shadow.id} shadow={shadow} tiles={tiles} margin={margin} fill="none" />
      ))}
      {islets.map((shadow) => (
        <ShadowOutline
          key={shadow.id}
          shadow={shadow}
          tiles={tiles}
          margin={margin}
          fill={explorerArt.regionShadow.fill}
        />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  shadows: { position: 'absolute', overflow: 'visible', transformOrigin: '0% 0%' },
});
