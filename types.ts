export enum GameState {
  Loading = "LOADING",
  GetReady = "GET_READY",
  Playing = "PLAYING",
  GameOver = "GAME_OVER",
}

export interface PipeData {
  x: number;
  y: number; // Y position of the top pipe's bottom edge
  passed: boolean;
}

export interface Assets {
  bird: HTMLImageElement;
  bg: HTMLImageElement;
  base: HTMLImageElement;
  pipeNorth: HTMLImageElement;
  pipeSouth: HTMLImageElement;
  message: HTMLImageElement;
  gameOver: HTMLImageElement;
  numbers: HTMLImageElement[];
}

export interface AudioAssets {
  wing: HTMLAudioElement;
  hit: HTMLAudioElement;
  die: HTMLAudioElement;
  point: HTMLAudioElement;
  swoosh: HTMLAudioElement;
}

export interface LeaderboardEntry {
  id: number;
  name: string;
  score: number;
  date: string;
}

declare global {
  interface Window {
    initSqlJs: (config: any) => Promise<any>;
  }
}
