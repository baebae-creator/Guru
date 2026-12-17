import type { ImageSourcePropType } from 'react-native';

/**
 * 구루·내부자 구 39명의 실사 얼굴 사진. 256×256 정사각 크롭, 로컬 에셋이라
 * 네트워크 없이도 항상 뜬다. 2026-12-17 대폭 확장한 신규 구루(122명 중 사진 없는 id)는
 * Avatar 가 이름 머리글자·색 원형으로 깔끔하게 폴백한다.
 */
const PHOTOS: Record<string, ImageSourcePropType> = {
  simons: require('../../assets/gurus/simons.jpg'),
  robertson: require('../../assets/gurus/robertson.jpg'),
  soros: require('../../assets/gurus/soros.jpg'),
  druckenmiller: require('../../assets/gurus/druckenmiller.jpg'),
  cohen: require('../../assets/gurus/cohen.jpg'),
  tudor: require('../../assets/gurus/tudor.jpg'),
  tepper: require('../../assets/gurus/tepper.jpg'),
  loeb: require('../../assets/gurus/loeb.jpg'),
  buffett: require('../../assets/gurus/buffett.jpg'),
  griffin: require('../../assets/gurus/griffin.jpg'),
  klarman: require('../../assets/gurus/klarman.jpg'),
  ackman: require('../../assets/gurus/ackman.jpg'),
  dalio: require('../../assets/gurus/dalio.jpg'),
  icahn: require('../../assets/gurus/icahn.jpg'),
  laffont: require('../../assets/gurus/laffont.jpg'),
  englander: require('../../assets/gurus/englander.jpg'),
  coleman: require('../../assets/gurus/coleman.jpg'),
  mandel: require('../../assets/gurus/mandel.jpg'),
  halvorsen: require('../../assets/gurus/halvorsen.jpg'),
  lilu: require('../../assets/gurus/lilu.jpg'),
  hohn: require('../../assets/gurus/hohn.jpg'),
  gates: require('../../assets/gurus/gates.jpg'),
  son: require('../../assets/gurus/son.jpg'),
  thiel: require('../../assets/gurus/thiel.jpg'),
  baron: require('../../assets/gurus/baron.jpg'),
  nvidia: require('../../assets/gurus/nvidia.jpg'),
  alphabet: require('../../assets/gurus/alphabet.jpg'),
  nps: require('../../assets/gurus/nps.jpg'),
  pif: require('../../assets/gurus/pif.jpg'),
  nbim: require('../../assets/gurus/nbim.jpg'),
  ark: require('../../assets/gurus/ark.jpg'),
  oaktree: require('../../assets/gurus/oaktree.jpg'),
  musk: require('../../assets/gurus/musk.jpg'),
  zuckerberg: require('../../assets/gurus/zuckerberg.jpg'),
  bezos: require('../../assets/gurus/bezos.jpg'),
  cook: require('../../assets/gurus/cook.jpg'),
  nadella: require('../../assets/gurus/nadella.jpg'),
  ellison: require('../../assets/gurus/ellison.jpg'),
  saylor: require('../../assets/gurus/saylor.jpg'),
};

export function guruPhoto(guruId?: string | null): ImageSourcePropType | undefined {
  if (!guruId) return undefined;
  return PHOTOS[guruId];
}

export const GURU_PHOTO_IDS = Object.keys(PHOTOS);
