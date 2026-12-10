import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C } from '../theme';

export type IconName =
  | 'home'
  | 'trophy'
  | 'search'
  | 'settings'
  | 'bell'
  | 'chevronRight'
  | 'arrowLeft'
  | 'plus'
  | 'check'
  | 'bookmark'
  | 'lock'
  | 'trendUp'
  | 'close'
  | 'arrowUpRight';

const PATHS: Record<IconName, React.ReactNode> = {
  home: (
    <Path d="M3.5 10.4 12 3.6l8.5 6.8V20a1 1 0 0 1-1 1h-4.6v-6.4H9.1V21H4.5a1 1 0 0 1-1-1z" />
  ),
  trophy: (
    <>
      <Path d="M8 21h8M12 17.2V21M7.2 4h9.6v4.6a4.8 4.8 0 0 1-9.6 0z" />
      <Path d="M7.2 6H4.4v1.6a3 3 0 0 0 3 3M16.8 6h2.8v1.6a3 3 0 0 1-3 3" />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={7.2} />
      <Path d="m16.5 16.5 4.5 4.5" />
    </>
  ),
  settings: (
    <>
      <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <Circle cx={15} cy={7} r={2} />
      <Circle cx={9} cy={17} r={2} />
    </>
  ),
  bell: (
    <>
      <Path d="M18 8.4a6 6 0 1 0-12 0c0 6.6-2.6 8.4-2.6 8.4h17.2S18 15 18 8.4" />
      <Path d="M13.7 20.4a2 2 0 0 1-3.4 0" />
    </>
  ),
  chevronRight: <Path d="M9.5 5.5 16 12l-6.5 6.5" />,
  arrowLeft: (
    <>
      <Path d="M19 12H5" />
      <Path d="m11 6-6 6 6 6" />
    </>
  ),
  plus: <Path d="M12 5.5v13M5.5 12h13" />,
  check: <Path d="m20 6.5-11 11-5-5" />,
  bookmark: <Path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.6-6.5 4.6v-16a1 1 0 0 1 1-1z" />,
  lock: (
    <>
      <Rect x={4.5} y={10.5} width={15} height={10} rx={2.4} />
      <Path d="M8 10.5V7.4a4 4 0 0 1 8 0v3.1" />
    </>
  ),
  trendUp: (
    <>
      <Path d="m3 17 5.6-5.6 3.6 3.6L21 6.4" />
      <Path d="M15.4 6.4H21v5.6" />
    </>
  ),
  close: <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  arrowUpRight: (
    <>
      <Path d="M7 17 17 7" />
      <Path d="M8.5 7H17v8.5" />
    </>
  ),
};

export function Icon({
  name,
  size = 22,
  color = C.textSub,
  strokeWidth = 1.8,
  fill = 'none',
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill={fill}>
        {PATHS[name]}
      </G>
    </Svg>
  );
}
