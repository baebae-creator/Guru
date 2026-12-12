import type { ImageSourcePropType } from 'react-native';

/**
 * 미 의회 의원 29명 사진(256×256). unitedstates/images 공개 초상(의회 공식 사진)을
 * `scripts/fetch_congress_trades.py` 가 내려받아 자른 로컬 에셋이다.
 * 파일이 없는 id 는 아바타가 머리글자로 돌아간다.
 */
const PHOTOS: Record<string, ImageSourcePropType> = {
  p000197: require('../../assets/congress/P000197.jpg'),
  m001243: require('../../assets/congress/M001243.jpg'),
  c001123: require('../../assets/congress/C001123.jpg'),
  s001217: require('../../assets/congress/S001217.jpg'),
  d000617: require('../../assets/congress/D000617.jpg'),
  g000583: require('../../assets/congress/G000583.jpg'),
  b001277: require('../../assets/congress/B001277.jpg'),
  t000278: require('../../assets/congress/T000278.jpg'),
  c001068: require('../../assets/congress/C001068.jpg'),
  r000605: require('../../assets/congress/R000605.jpg'),
  t000490: require('../../assets/congress/T000490.jpg'),
  m001236: require('../../assets/congress/M001236.jpg'),
  b001236: require('../../assets/congress/B001236.jpg'),
  h000273: require('../../assets/congress/H000273.jpg'),
  k000398: require('../../assets/congress/K000398.jpg'),
  c001114: require('../../assets/congress/C001114.jpg'),
  s001232: require('../../assets/congress/S001232.jpg'),
  s001203: require('../../assets/congress/S001203.jpg'),
  w000802: require('../../assets/congress/W000802.jpg'),
  b001288: require('../../assets/congress/B001288.jpg'),
  w000805: require('../../assets/congress/W000805.jpg'),
  m001242: require('../../assets/congress/M001242.jpg'),
  c001088: require('../../assets/congress/C001088.jpg'),
  w000779: require('../../assets/congress/W000779.jpg'),
  c001047: require('../../assets/congress/C001047.jpg'),
  f000479: require('../../assets/congress/F000479.jpg'),
  p000595: require('../../assets/congress/P000595.jpg'),
  p000603: require('../../assets/congress/P000603.jpg'),
  b001299: require('../../assets/congress/B001299.jpg'),
};

export function congressPhoto(memberId?: string | null): ImageSourcePropType | undefined {
  if (!memberId) return undefined;
  return PHOTOS[memberId.toLowerCase()];
}
