import React, { useRef, useEffect, useState, useCallback } from "react";
import {
  Assets,
  AudioAssets,
  GameState,
  PipeData,
  LeaderboardEntry,
} from "../types";
import { loadImages, loadAudio } from "../services/assetLoader";
import {
  initDatabase,
  addScore,
  getLeaderboard,
  renameUser,
} from "../services/database";
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  GRAVITY,
  JUMP_STRENGTH,
  PIPE_SPEED,
  PIPE_SPAWN_RATE,
  PIPE_GAP,
  GROUND_Y,
} from "../constants";

const GameCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);

  // Time Step Refs for 60FPS locking
  const lastTimeRef = useRef<number>(0);
  const accumulatorRef = useRef<number>(0);

  // Game State Refs (for Loop)
  const gameStateRef = useRef<GameState>(GameState.Loading);
  const framesRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const highScoreRef = useRef<number>(0);

  // Physics Refs
  const birdY = useRef<number>(CANVAS_HEIGHT / 2);
  const birdVelocity = useRef<number>(0);
  const birdRotation = useRef<number>(0);
  const pipesRef = useRef<PipeData[]>([]);
  const groundXRef = useRef<number>(0);

  // Assets Refs
  const assetsRef = useRef<Assets | null>(null);
  const audioRef = useRef<AudioAssets | null>(null);

  // React State for UI Overlays
  const [isLoaded, setIsLoaded] = useState(false);
  const [showGameOverScreen, setShowGameOverScreen] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>(
    []
  );

  // Input State
  const [playerName, setPlayerName] = useState("");
  const [scoreSubmitted, setScoreSubmitted] = useState(false);

  const playSound = (sound: keyof AudioAssets) => {
    if (audioRef.current) {
      const s = audioRef.current[sound];
      s.currentTime = 0;
      s.play().catch(() => {
        /* Ignore auto-play blocking */
      });
    }
  };

  const resetGame = () => {
    birdY.current = CANVAS_HEIGHT / 2;
    birdVelocity.current = 0;
    birdRotation.current = 0;
    pipesRef.current = [];
    scoreRef.current = 0;
    framesRef.current = 0;
    gameStateRef.current = GameState.GetReady;
    setShowGameOverScreen(false);
    setShowLeaderboard(false);
    // Do not reset scoreSubmitted if name is saved, but we need to reset the UI state for the next run logic if needed
    // Actually, we keep scoreSubmitted true if a user is logged in to hide input.
    const savedName = localStorage.getItem("flappyUserName");
    if (savedName) {
      setScoreSubmitted(true);
    } else {
      setScoreSubmitted(false);
    }
    playSound("swoosh");
  };

  const handleShare = () => {
    const text = `I scored ${scoreRef.current} in Flappy Bird React! Can you beat my high score of ${highScoreRef.current}?`;
    if (navigator.share) {
      navigator
        .share({
          title: "Flappy Bird React",
          text: text,
          url: window.location.href,
        })
        .catch(console.error);
    } else {
      navigator.clipboard.writeText(text + " " + window.location.href);
      alert("Score copied to clipboard!");
    }
  };

  const handleSaveScore = async () => {
    if (!playerName.trim()) {
      alert("Please enter a name!");
      return;
    }
    const name = playerName.trim().substring(0, 10).toUpperCase();

    // Check if this is a rename operation
    const oldName = localStorage.getItem("flappyUserName");
    if (oldName && oldName !== name) {
      await renameUser(oldName, name);
    }

    localStorage.setItem("flappyUserName", name); // Persist name
    await addScore(name, scoreRef.current);
    setScoreSubmitted(true);
    fetchLeaderboard();
  };

  const enableEditMode = () => {
    // Allow user to edit the existing name
    setScoreSubmitted(false);
  };

  const fetchLeaderboard = async () => {
    const data = await getLeaderboard(10);
    setLeaderboardData(data);
  };

  const toggleLeaderboard = () => {
    if (!showLeaderboard) {
      fetchLeaderboard();
    }
    setShowLeaderboard(!showLeaderboard);
  };

  const jump = () => {
    birdVelocity.current = JUMP_STRENGTH;
    playSound("wing");
  };

  // Check for rect intersection with a smaller hitbox for the bird
  const checkCollision = (pipeX: number, pipeY: number) => {
    const birdX = 50;
    const birdW = 34;
    const birdH = 24;

    // Define a tighter hitbox for the bird to be forgiving
    const hitBoxPaddingX = 6;
    const hitBoxPaddingY = 6;

    const birdHitLeft = birdX + hitBoxPaddingX;
    const birdHitRight = birdX + birdW - hitBoxPaddingX;
    const birdHitTop = birdY.current - 12 + hitBoxPaddingY;
    const birdHitBottom = birdY.current + 12 - hitBoxPaddingY;

    const pipeWidth = 52;
    const pipeHeight = 320; // Height of the pipe sprite source

    // Pipe Hitboxes
    const topPipeLeft = pipeX;
    const topPipeRight = pipeX + pipeWidth;
    const topPipeBottom = pipeY + pipeHeight;

    const bottomPipeLeft = pipeX;
    const bottomPipeRight = pipeX + pipeWidth;
    const bottomPipeTop = pipeY + pipeHeight + PIPE_GAP;

    // Check intersection
    if (birdHitRight > topPipeLeft && birdHitLeft < topPipeRight) {
      // Inside the horizontal pipe area
      if (birdHitTop < topPipeBottom || birdHitBottom > bottomPipeTop) {
        return true;
      }
    }
    return false;
  };

  const updatePhysics = () => {
    const state = gameStateRef.current;

    // Move Ground
    if (state !== GameState.GameOver) {
      groundXRef.current = (groundXRef.current - PIPE_SPEED) % 24; // 24 is modulo for seamless pattern
    }

    if (state === GameState.GetReady) {
      // Bobbing effect
      birdY.current =
        CANVAS_HEIGHT / 2 - 10 + Math.sin(framesRef.current * 0.1) * 5;
    }

    if (state === GameState.Playing || state === GameState.GameOver) {
      // Apply Gravity
      birdVelocity.current += GRAVITY;
      birdY.current += birdVelocity.current;

      // Rotation based on velocity
      if (birdVelocity.current < JUMP_STRENGTH / 2) {
        birdRotation.current = (-25 * Math.PI) / 180;
      } else if (state === GameState.Playing) {
        // Tilt down
        birdRotation.current += (2 * Math.PI) / 180;
        if (birdRotation.current > (90 * Math.PI) / 180) {
          birdRotation.current = (90 * Math.PI) / 180;
        }
      } else if (state === GameState.GameOver) {
        // Fast drop rotation
        birdRotation.current += (10 * Math.PI) / 180;
        if (birdRotation.current > (90 * Math.PI) / 180) {
          birdRotation.current = (90 * Math.PI) / 180;
        }
      }

      // Floor Collision
      if (birdY.current + 12 >= GROUND_Y) {
        // 12 is half bird height approx
        birdY.current = GROUND_Y - 12;
        if (state === GameState.Playing) {
          triggerGameOver();
        }
      }
    }

    if (state === GameState.Playing) {
      // Pipe Logic
      if (framesRef.current % PIPE_SPAWN_RATE === 0) {
        const minPipeY = -200; // Top pipe hidden area
        const maxPipeY = -50;
        // Random position for the top pipe's bottom edge
        const yPos =
          Math.floor(Math.random() * (maxPipeY - minPipeY + 1)) + minPipeY;

        pipesRef.current.push({
          x: CANVAS_WIDTH,
          y: yPos,
          passed: false,
        });
      }

      pipesRef.current.forEach((pipe) => {
        pipe.x -= PIPE_SPEED;

        // Collision Detection
        if (checkCollision(pipe.x, pipe.y)) {
          triggerGameOver();
        }

        // Score
        if (pipe.x + 52 < 50 && !pipe.passed) {
          // 50 is bird x
          scoreRef.current += 1;
          pipe.passed = true;
          playSound("point");
        }
      });

      // Remove off-screen pipes
      if (pipesRef.current.length > 0 && pipesRef.current[0].x < -60) {
        pipesRef.current.shift();
      }
    }

    framesRef.current++;
  };

  const triggerGameOver = async () => {
    gameStateRef.current = GameState.GameOver;
    playSound("hit");
    setTimeout(() => playSound("die"), 300);

    // Update High Score (Local)
    if (scoreRef.current > highScoreRef.current) {
      highScoreRef.current = scoreRef.current;
      localStorage.setItem("flappyHighScore", highScoreRef.current.toString());
    }

    // Check for saved user and Auto-Save score
    const savedName = localStorage.getItem("flappyUserName");
    if (savedName) {
      await addScore(savedName, scoreRef.current);
      setPlayerName(savedName);
      setScoreSubmitted(true);
      fetchLeaderboard();
    } else {
      setScoreSubmitted(false);
      setPlayerName("");
    }

    // Show UI buttons (small delay for effect)
    setTimeout(() => {
      setShowGameOverScreen(true);
    }, 500);
  };

  const drawScore = (
    ctx: CanvasRenderingContext2D,
    currentScore: number,
    centerX: number,
    centerY: number,
    scale: number = 1,
    alignRight: boolean = false
  ) => {
    const assets = assetsRef.current;
    if (!assets) return;

    const scoreStr = currentScore.toString();
    let totalWidth = 0;
    // Calculate width
    for (let i = 0; i < scoreStr.length; i++) {
      const digit = parseInt(scoreStr[i]);
      totalWidth += assets.numbers[digit].width;
    }
    totalWidth *= scale;

    let currentX = centerX - totalWidth / 2;
    if (alignRight) {
      currentX = centerX - totalWidth;
    }

    for (let i = 0; i < scoreStr.length; i++) {
      const digit = parseInt(scoreStr[i]);
      const img = assets.numbers[digit];
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, currentX, centerY, w, h);
      currentX += w;
    }
  };

  const drawMedal = (
    ctx: CanvasRenderingContext2D,
    score: number,
    x: number,
    y: number
  ) => {
    let colorOuter = "";
    let colorInner = "";
    let shadow = "";

    if (score < 10) return; // No medal

    if (score >= 40) {
      // Platinum
      colorOuter = "#e5e4e2";
      colorInner = "#ffffff";
      shadow = "#a0a0a0";
    } else if (score >= 30) {
      // Gold
      colorOuter = "#f6d124";
      colorInner = "#fae066";
      shadow = "#d48619";
    } else if (score >= 20) {
      // Silver
      colorOuter = "#c8d0da";
      colorInner = "#e4eaf0";
      shadow = "#7f90a2";
    } else {
      // Bronze
      colorOuter = "#d47f37";
      colorInner = "#e6a364";
      shadow = "#8c4b1f";
    }

    const radius = 22;

    ctx.save();
    // Shadow/Border
    ctx.beginPath();
    ctx.arc(x, y, radius + 2, 0, Math.PI * 2);
    ctx.fillStyle = "#543847";
    ctx.fill();

    // Main body
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = colorOuter;
    ctx.fill();

    // Inner Shine
    ctx.beginPath();
    ctx.arc(x, y, radius - 4, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = shadow;
    ctx.stroke();

    // Glint
    ctx.beginPath();
    ctx.arc(x - 8, y - 8, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fill();

    ctx.restore();
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const assets = assetsRef.current;
    if (!assets) return;

    // 1. Draw Background
    ctx.drawImage(assets.bg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 2. Draw Pipes
    pipesRef.current.forEach((pipe) => {
      // Top Pipe (Rotated)
      ctx.save();
      ctx.translate(pipe.x + 26, pipe.y + 320); // Pivot at bottom center of image
      ctx.rotate(Math.PI); // Flip 180
      ctx.drawImage(assets.pipeNorth, -26, 0);
      ctx.restore();

      // Bottom Pipe
      const bottomPipeY = pipe.y + 320 + PIPE_GAP;
      ctx.drawImage(assets.pipeSouth, pipe.x, bottomPipeY);
    });

    // 3. Draw Ground
    ctx.drawImage(assets.base, groundXRef.current, GROUND_Y, 336, 112);

    // 4. Draw Bird
    ctx.save();
    const birdX = 50; // Fixed X position
    ctx.translate(birdX + 17, birdY.current + 12); // Pivot center
    ctx.rotate(birdRotation.current);
    ctx.drawImage(assets.bird, -17, -12);
    ctx.restore();

    // 5. Draw UI
    if (gameStateRef.current === GameState.GetReady) {
      const msgX = (CANVAS_WIDTH - assets.message.width) / 2;
      const msgY = 100;
      ctx.drawImage(assets.message, msgX, msgY);
    } else if (gameStateRef.current === GameState.Playing) {
      // Draw Score (Big numbers)
      drawScore(ctx, scoreRef.current, CANVAS_WIDTH / 2, 50);
    } else if (gameStateRef.current === GameState.GameOver) {
      // Draw Game Over Text
      const goX = (CANVAS_WIDTH - assets.gameOver.width) / 2;
      const goY = 60; // Moved up slightly to fit input
      ctx.drawImage(assets.gameOver, goX, goY);

      // Draw Score Board Panel
      const boardW = 238; // Slightly wider for the design
      const boardH = 126;
      const boardX = (CANVAS_WIDTH - boardW) / 2;
      const boardY = 150; // Moved up

      // Board Background
      ctx.fillStyle = "#ACCE96";
      ctx.fillRect(boardX, boardY, boardW, boardH);

      // Dark Border
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#543847"; // Dark Brown
      ctx.strokeRect(boardX, boardY, boardW, boardH);

      // Inner Bevel/Border
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#89A474"; // Slightly darker green
      ctx.strokeRect(boardX + 4, boardY + 4, boardW - 8, boardH - 8);

      // Labels
      ctx.fillStyle = "#E08020"; // Orange Text
      ctx.font = "10px 'Press Start 2P'";

      // MEDAL Label
      ctx.textAlign = "center";
      ctx.fillText("MEDAL", boardX + 55, boardY + 30);

      // SCORE Label
      ctx.textAlign = "right";
      ctx.fillText("SCORE", boardX + boardW - 25, boardY + 30);

      // HIGH SCORE Label
      ctx.fillText("HIGH SCORE", boardX + boardW - 25, boardY + 75);

      // Draw Medal (Left side)
      drawMedal(ctx, scoreRef.current, boardX + 55, boardY + 70);

      // Scores (Small numbers via scaling)
      // Current Score (Below SCORE label)
      drawScore(
        ctx,
        scoreRef.current,
        boardX + boardW - 25,
        boardY + 38,
        0.6,
        true
      );

      // Best Score (Below HIGH SCORE label)
      drawScore(
        ctx,
        highScoreRef.current,
        boardX + boardW - 25,
        boardY + 83,
        0.6,
        true
      );

      // NEW label badge
      if (scoreRef.current > 0 && scoreRef.current >= highScoreRef.current) {
        const badgeX = boardX + 130;
        const badgeY = boardY + 55;
        const badgeW = 32;
        const badgeH = 16;

        ctx.fillStyle = "#E04040";
        ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

        ctx.fillStyle = "#FFF";
        ctx.font = "8px 'Press Start 2P'";
        ctx.textAlign = "center";
        ctx.fillText("NEW", badgeX + badgeW / 2, badgeY + 11);
      }
    }
  };

  const loop = useCallback((timestamp: number) => {
    // Initialize lastTimeRef on first frame
    if (!lastTimeRef.current) {
      lastTimeRef.current = timestamp;
    }

    // Calculate time difference
    const deltaTime = timestamp - lastTimeRef.current;
    lastTimeRef.current = timestamp;

    // Accumulate time
    accumulatorRef.current += deltaTime;

    // Fixed time step: 1000ms / 60fps = 16.666ms
    const fixedTimeStep = 1000 / 60;

    if (accumulatorRef.current > 250) {
      accumulatorRef.current = 250;
    }

    let shouldDraw = false;

    while (accumulatorRef.current >= fixedTimeStep) {
      updatePhysics();
      accumulatorRef.current -= fixedTimeStep;
      shouldDraw = true;
    }

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      draw(ctx);
    }

    requestRef.current = requestAnimationFrame(loop);
  }, []);

  // Initial Load
  useEffect(() => {
    const saved = localStorage.getItem("flappyHighScore");
    if (saved) highScoreRef.current = parseInt(saved, 10);

    const init = async () => {
      try {
        await initDatabase(); // Init SQLite
        assetsRef.current = await loadImages();
        audioRef.current = loadAudio();
        setIsLoaded(true);
        gameStateRef.current = GameState.GetReady;

        requestRef.current = requestAnimationFrame(loop);
      } catch (e) {
        console.error("Failed to init game", e);
      }
    };
    init();

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [loop]);

  // Handle Inputs
  const handleInput = useCallback(() => {
    if (!isLoaded) return;
    if (showLeaderboard) return; // Disable game input when leaderboard is open

    const state = gameStateRef.current;

    if (state === GameState.GetReady) {
      gameStateRef.current = GameState.Playing;
      jump();
    } else if (state === GameState.Playing) {
      jump();
    }
  }, [isLoaded, showLeaderboard]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        if (gameStateRef.current === GameState.GameOver && showLeaderboard)
          return;
        e.preventDefault();
        if (gameStateRef.current !== GameState.GameOver) {
          handleInput();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleInput, showLeaderboard]);

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-gray-900 overflow-hidden select-none">
      {!isLoaded && (
        <div className="text-white font-bold animate-pulse">
          LOADING ASSETS & DB...
        </div>
      )}

      {/* Canvas Layer */}
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          if (gameStateRef.current !== GameState.GameOver) {
            handleInput();
          }
        }}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="shadow-2xl rounded cursor-pointer"
        style={{
          width: "100%",
          height: "100%",
          maxHeight: "80vh",
          maxWidth: "45vh",
          imageRendering: "pixelated",
        }}
      />

      {/* Game Over UI Overlay */}
      {showGameOverScreen && !showLeaderboard && (
        <div className="absolute bottom-[10%] w-[80%] max-w-[280px] flex flex-col items-center animate-in fade-in zoom-in duration-300 z-20">
          {/* Score Input or Saved Message */}
          {!scoreSubmitted ? (
            <div className="flex gap-2 mb-4 w-full">
              <input
                type="text"
                maxLength={10}
                placeholder="NAME"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.toUpperCase())}
                className="flex-1 bg-[#D0E8B0] border-2 border-[#543847] text-[#543847] p-2 font-['Press_Start_2P'] text-xs outline-none uppercase placeholder-[#89A474]"
              />
              <button
                onClick={handleSaveScore}
                className="bg-[#E08020] border-2 border-[#8a4d13] text-white font-['Press_Start_2P'] text-xs px-2 shadow-[0_4px_0_#8a4d13] active:translate-y-1 active:shadow-none"
              >
                OK
              </button>
            </div>
          ) : (
            <div className="mb-4 w-full flex flex-col items-center">
              <div className="text-[#D0E8B0] font-['Press_Start_2P'] text-xs text-shadow-black mb-2">
                SAVED AS {playerName}!
              </div>
              <button
                onClick={enableEditMode}
                className="text-[#E08020] text-[10px] underline hover:text-[#f6d124] font-['Press_Start_2P']"
              >
                EDIT NAME
              </button>
            </div>
          )}

          <div className="flex gap-2 w-full justify-center">
            <button
              onClick={resetGame}
              className="bg-[#40a4d8] border-2 border-[#1e506a] text-white font-['Press_Start_2P'] text-xs px-4 py-3 shadow-[0_4px_0_#1e506a] hover:translate-y-1 hover:shadow-[0_2px_0_#1e506a] active:translate-y-1 active:shadow-none transition-all flex-1"
            >
              START
            </button>
            <button
              onClick={toggleLeaderboard}
              className="bg-[#f6d124] border-2 border-[#d48619] text-white font-['Press_Start_2P'] text-xs px-4 py-3 shadow-[0_4px_0_#d48619] hover:translate-y-1 hover:shadow-[0_2px_0_#d48619] active:translate-y-1 active:shadow-none transition-all"
              title="Leaderboard"
            >
              RANK
            </button>
            <button
              onClick={handleShare}
              className="bg-[#E08020] border-2 border-[#8a4d13] text-white font-['Press_Start_2P'] text-xs px-4 py-3 shadow-[0_4px_0_#8a4d13] hover:translate-y-1 hover:shadow-[0_2px_0_#8a4d13] active:translate-y-1 active:shadow-none transition-all"
            >
              SHARE
            </button>
          </div>
        </div>
      )}

      {/* Leaderboard Modal */}
      {showLeaderboard && (
        <div className="absolute inset-0 bg-black/60 z-30 flex items-center justify-center p-4">
          <div className="bg-[#D0E8B0] border-4 border-[#543847] p-4 w-full max-w-[320px] rounded relative shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-[#E08020] font-['Press_Start_2P'] text-sm drop-shadow-sm">
                TOP 10
              </h2>
            </div>

            <div className="space-y-2 mb-4 max-h-[300px] overflow-y-auto">
              {leaderboardData.length === 0 ? (
                <div className="text-center text-[#543847] text-xs font-['Press_Start_2P'] py-4">
                  No scores yet!
                </div>
              ) : (
                leaderboardData.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="flex justify-between text-[10px] font-['Press_Start_2P'] text-[#543847] border-b border-[#89A474] pb-2"
                  >
                    <span className="w-6 text-right mr-2">{idx + 1}.</span>
                    <span className="flex-1 text-left truncate">
                      {entry.name}
                    </span>
                    <span className="text-[#E04040]">{entry.score}</span>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-center">
              <button
                onClick={toggleLeaderboard}
                className="bg-[#40a4d8] border-2 border-[#1e506a] text-white font-['Press_Start_2P'] text-xs px-4 py-2 shadow-[0_4px_0_#1e506a] active:translate-y-1 active:shadow-none"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameCanvas;
