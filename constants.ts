
export const CANVAS_WIDTH = 288;
export const CANVAS_HEIGHT = 512;

// Physics
export const GRAVITY = 0.25;
export const JUMP_STRENGTH = -4.6;
export const PIPE_SPEED = 2; // Speed at which pipes move left
export const PIPE_SPAWN_RATE = 100; // Frames between pipe spawns
export const PIPE_GAP = 100; // Vertical gap between pipes
export const GROUND_Y = 400; // Where the ground starts (approx 512 - 112)

// Asset URLs (Direct from samuelcust/flappy-bird-assets)
const BASE_URL = 'https://raw.githubusercontent.com/samuelcust/flappy-bird-assets/master';

export const IMAGES = {
  bg: `${BASE_URL}/sprites/background-day.png`,
  bird: `${BASE_URL}/sprites/yellowbird-midflap.png`,
  base: `${BASE_URL}/sprites/base.png`,
  pipe: `${BASE_URL}/sprites/pipe-green.png`,
  message: `${BASE_URL}/sprites/message.png`,
  gameOver: `${BASE_URL}/sprites/gameover.png`,
  numbers: [
    `${BASE_URL}/sprites/0.png`,
    `${BASE_URL}/sprites/1.png`,
    `${BASE_URL}/sprites/2.png`,
    `${BASE_URL}/sprites/3.png`,
    `${BASE_URL}/sprites/4.png`,
    `${BASE_URL}/sprites/5.png`,
    `${BASE_URL}/sprites/6.png`,
    `${BASE_URL}/sprites/7.png`,
    `${BASE_URL}/sprites/8.png`,
    `${BASE_URL}/sprites/9.png`,
  ]
};

export const AUDIO = {
  wing: `${BASE_URL}/audio/wing.wav`,
  hit: `${BASE_URL}/audio/hit.wav`,
  die: `${BASE_URL}/audio/die.wav`,
  point: `${BASE_URL}/audio/point.wav`,
  swoosh: `${BASE_URL}/audio/swoosh.wav`,
};
