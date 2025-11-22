
import { Assets, AudioAssets } from '../types';
import { IMAGES, AUDIO } from '../constants';

export const loadImages = async (): Promise<Assets> => {
  const loadImg = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = src;
      img.onload = () => resolve(img);
      img.onerror = (e) => {
        console.error(`Failed to load image: ${src}`, e);
        reject(e);
      };
    });
  };

  try {
    const [
      bg, bird, base, pipe, message, gameOver, ...numbers
    ] = await Promise.all([
      loadImg(IMAGES.bg),
      loadImg(IMAGES.bird),
      loadImg(IMAGES.base),
      loadImg(IMAGES.pipe),
      loadImg(IMAGES.message),
      loadImg(IMAGES.gameOver),
      ...IMAGES.numbers.map(src => loadImg(src))
    ]);

    return {
      bg,
      bird,
      base,
      pipeNorth: pipe,
      pipeSouth: pipe,
      message,
      gameOver,
      numbers,
    };
  } catch (error) {
    console.error("Failed to load images", error);
    throw error;
  }
};

export const loadAudio = (): AudioAssets => {
  const loadSound = (src: string) => {
    const audio = new Audio(src);
    audio.preload = 'auto';
    return audio;
  };

  return {
    wing: loadSound(AUDIO.wing),
    hit: loadSound(AUDIO.hit),
    die: loadSound(AUDIO.die),
    point: loadSound(AUDIO.point),
    swoosh: loadSound(AUDIO.swoosh),
  };
};
