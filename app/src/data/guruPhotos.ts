import type { ImageSourcePropType } from 'react-native';

/**
 * 구루 21명의 실사 얼굴 사진. 256×256 정사각 크롭, 로컬 에셋이라
 * 네트워크 없이도 항상 뜬다. 파일이 없는 id는 아바타가 머리글자로 돌아간다.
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
};

export function guruPhoto(guruId?: string | null): ImageSourcePropType | undefined {
  if (!guruId) return undefined;
  return PHOTOS[guruId];
}

export const GURU_PHOTO_IDS = Object.keys(PHOTOS);
