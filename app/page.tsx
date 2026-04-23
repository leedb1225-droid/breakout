"use client";

import React, { useState, useEffect, useRef } from "react";
import confetti from "canvas-confetti";
import { Pause, X, Play, RotateCcw, Trophy, Clock } from "lucide-react";

// Constants
const BRICK_ROWS = 5;
const BRICK_COLS = 8;
const PADDLE_WIDTH = 120;
const PADDLE_HEIGHT = 12;
const BALL_RADIUS = 8;
const INITIAL_BALL_SPEED = 1.5;
const KEYBOARD_PADDLE_SPEED = 4;
const PADDLE_LERP = 0.12;

const COLORS = {
  RED: "#ff8a80",
  ORANGE: "#ffd180",
  YELLOW: "#ffff8d",
  BLUE: "#80d8ff",
  GREEN: "#b9f6ca",
  PURPLE: "#ea80fc",
};

const COLOR_LIST = Object.values(COLORS);

export default function BreakoutGame() {
  const [gameState, setGameState] = useState<"START" | "COUNTDOWN" | "PLAYING" | "PAUSED" | "GAMEOVER" | "WIN">("START");
  const [userName, setUserName] = useState("");
  const [lives, setLives] = useState(3);
  const [countdown, setCountdown] = useState(3);
  const [redBricksCleared, setRedBricksCleared] = useState(0);
  const [time, setTime] = useState(0);
  const [hasStartedBefore, setHasStartedBefore] = useState(false);
  const [rankings, setRankings] = useState<any[]>([]);
  const [connectTime, setConnectTime] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef<number | null>(null);

  const paddleX = useRef(0);
  const targetX = useRef(0);
  const ball = useRef({ x: 0, y: 0, dx: 0, dy: 0 });
  const bricks = useRef<any[]>([]);
  const keys = useRef<{ [key: string]: boolean }>({});
  const gameStateRef = useRef(gameState);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Timer logic
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameState === "PLAYING") {
      interval = setInterval(() => {
        setTime((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [gameState]);

  const displayTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const formatTimeForSheet = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const timeToSeconds = (timeStr: any) => {
    if (timeStr === null || timeStr === undefined) return 999999;
    const str = String(timeStr);

    // If it's a simple MM:SS or HH:MM:SS
    const parts = str.split(':');
    if (parts.length === 2) return parseInt(parts[0]) * 60 + parseInt(parts[1]);
    if (parts.length === 3) return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);

    // ISO/Date handling
    if (str.includes('T')) {
      try {
        const timePart = str.split('T')[1].split('.')[0];
        const tParts = timePart.split(':');
        const h = parseInt(tParts[0]);
        const m = parseInt(tParts[1]);
        const s = parseInt(tParts[2]);
        if (h > 5) return m * 60 + s;
        return h * 3600 + m * 60 + s;
      } catch (e) { return 999999; }
    }
    return parseInt(str) || 999999;
  };

  const formatRankingTime = (timeStr: any) => {
    if (!timeStr) return "--:--";
    const str = String(timeStr);
    // If it's already in MM:SS format and doesn't look like a weird offset
    if (/^\d{2}:\d{2}$/.test(str) && !str.startsWith("39") && !str.startsWith("09")) {
      return str;
    }
    const totalSeconds = timeToSeconds(timeStr);
    if (totalSeconds >= 999999) return str; // Fallback to raw string
    return displayTime(totalSeconds);
  };

  const fetchRankings = async () => {
    try {
      const res = await fetch("/api/rankings");
      const data = await res.json();
      if (Array.isArray(data)) {
        const sorted = data.sort((a, b) => timeToSeconds(a.finishTime) - timeToSeconds(b.finishTime));
        setRankings(sorted.slice(0, 3));
      }
    } catch (err) { console.error("Rankings Fetch Error:", err); }
  };

  useEffect(() => { fetchRankings(); }, []);

  const saveRanking = async () => {
    const body = {
      timestamp: connectTime,
      name: userName,
      finishTime: displayTime(time), // Will be prefixed with ' in GAS or handled here
    };
    try {
      await fetch("/api/rankings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setTimeout(fetchRankings, 2000);
    } catch (err) { console.error("Save Error:", err); }
  };

  useEffect(() => {
    if (gameState === "WIN") {
      saveRanking();
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    }
  }, [gameState]);

  // Keyboard Handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.key] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.key] = false; };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState !== "PLAYING" && gameState !== "COUNTDOWN") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    let newX = mouseX - PADDLE_WIDTH / 2;
    const offsetLeft = (canvas.width - 680) / 2;
    const gameLeft = offsetLeft - 20;
    const gameRight = offsetLeft + 680 + 20;
    if (newX < gameLeft) newX = gameLeft;
    if (newX > gameRight - PADDLE_WIDTH) newX = gameRight - PADDLE_WIDTH;
    targetX.current = newX;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState !== "PLAYING" && gameState !== "COUNTDOWN") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    const mouseX = ((touch.clientX - rect.left) / rect.width) * canvas.width;

    let newX = mouseX - PADDLE_WIDTH / 2;
    const offsetLeft = (canvas.width - 680) / 2;
    const gameLeft = offsetLeft - 20;
    const gameRight = offsetLeft + 680 + 20;
    if (newX < gameLeft) newX = gameLeft;
    if (newX > gameRight - PADDLE_WIDTH) newX = gameRight - PADDLE_WIDTH;
    targetX.current = newX;
  };

  useEffect(() => {
    if (gameState === "PLAYING" || gameState === "PAUSED" || gameState === "COUNTDOWN") {
      if (bgMusicRef.current) {
        bgMusicRef.current.volume = 0.1;
        bgMusicRef.current.play().catch(() => { });
      }
    } else {
      if (bgMusicRef.current) {
        bgMusicRef.current.pause();
        bgMusicRef.current.currentTime = 0;
      }
    }
  }, [gameState]);

  const audioContextRef = useRef<AudioContext | null>(null);

  const playCollisionSound = (isBrick = false) => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioContextRef.current;
    if (ctx.state === "suspended") ctx.resume();

    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    oscillator.type = isBrick ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(isBrick ? 600 : 400, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(100, ctx.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1);
    
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.1);
  };

  const initGame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const padding = 12;
    const offsetTop = 50;
    const brickAreaWidth = 680;
    const brickWidth = (brickAreaWidth - (BRICK_COLS - 1) * padding) / BRICK_COLS;
    const offsetLeft = (canvas.width - brickAreaWidth) / 2;

    const totalBricks = BRICK_ROWS * BRICK_COLS;
    const redBrickCount = Math.floor(totalBricks * 0.3);
    const colorPool = [];
    for (let i = 0; i < redBrickCount; i++) colorPool.push(COLORS.RED);
    while (colorPool.length < totalBricks) {
      const randomColor = COLOR_LIST[Math.floor(Math.random() * COLOR_LIST.length)];
      if (randomColor !== COLORS.RED) colorPool.push(randomColor);
      else colorPool.push(COLOR_LIST[1]);
    }
    for (let i = colorPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [colorPool[i], colorPool[j]] = [colorPool[j], colorPool[i]];
    }

    const newBricks = [];
    for (let r = 0; r < BRICK_ROWS; r++) {
      for (let c = 0; c < BRICK_COLS; c++) {
        newBricks.push({
          x: c * (brickWidth + padding) + offsetLeft,
          y: r * (25 + padding) + offsetTop,
          width: brickWidth,
          height: 25,
          status: 1,
          color: colorPool[r * BRICK_COLS + c],
        });
      }
    }

    bricks.current = newBricks;
    paddleX.current = (canvas.width - PADDLE_WIDTH) / 2;
    targetX.current = paddleX.current;
    ball.current = {
      x: canvas.width / 2,
      y: canvas.height - 120,
      dx: INITIAL_BALL_SPEED * (Math.random() > 0.5 ? 1 : -1),
      dy: -INITIAL_BALL_SPEED,
    };
    setRedBricksCleared(0);
    setLives(3);
    livesRef.current = 3;
    setTime(0);
    setConnectTime(new Date().toISOString().replace('T', ' ').split('.')[0]);
  };

  useEffect(() => {
    if ((gameState === "COUNTDOWN" || gameState === "PLAYING") && bricks.current.length === 0) {
      setTimeout(() => initGame(), 50);
    }
  }, [gameState]);

  const effectsRef = useRef<{ x: number, y: number, life: number, text: string }[]>([]);

  const updatePhysics = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paddleX.current += (targetX.current - paddleX.current) * PADDLE_LERP;
    const brickAreaWidth = 680;
    const offsetLeft = (canvas.width - brickAreaWidth) / 2;
    const gameLeft = offsetLeft - 20;
    const gameRight = offsetLeft + brickAreaWidth + 20;

    if (keys.current["ArrowRight"] && targetX.current < gameRight - PADDLE_WIDTH) {
      targetX.current += KEYBOARD_PADDLE_SPEED;
    } else if (keys.current["ArrowLeft"] && targetX.current > gameLeft) {
      targetX.current -= KEYBOARD_PADDLE_SPEED;
    }

    ball.current.x += ball.current.dx;
    ball.current.y += ball.current.dy;

    if (ball.current.x + BALL_RADIUS > gameRight || ball.current.x - BALL_RADIUS < gameLeft) {
      ball.current.dx = -ball.current.dx;
      if (ball.current.x + BALL_RADIUS > gameRight) ball.current.x = gameRight - BALL_RADIUS;
      if (ball.current.x - BALL_RADIUS < gameLeft) ball.current.x = gameLeft + BALL_RADIUS;
    }

    const paddleY = canvas.height - PADDLE_HEIGHT - 5;

    if (ball.current.y - BALL_RADIUS < 0) {
      ball.current.dy = -ball.current.dy;
      ball.current.y = BALL_RADIUS; // Avoid stuck
    } else if (ball.current.y + BALL_RADIUS >= paddleY && ball.current.y - BALL_RADIUS <= paddleY + PADDLE_HEIGHT) {
      // Check if hitting paddle surface
      if (ball.current.x > paddleX.current && ball.current.x < paddleX.current + PADDLE_WIDTH && ball.current.dy > 0) {
        const relativeIntersectX = (ball.current.x - (paddleX.current + PADDLE_WIDTH / 2)) / (PADDLE_WIDTH / 2);
        const bounceAngle = relativeIntersectX * (Math.PI / 3);
        const speed = Math.sqrt(ball.current.dx * ball.current.dx + ball.current.dy * ball.current.dy);
        ball.current.dx = speed * Math.sin(bounceAngle);
        ball.current.dy = -speed * Math.cos(bounceAngle);
        ball.current.y = paddleY - BALL_RADIUS; // Avoid multiple hits
        playCollisionSound(false);
      }
    } else if (ball.current.y - BALL_RADIUS > canvas.height) {
      // Ball fell off the screen
      handleLifeLoss();
    }

    for (let i = 0; i < bricks.current.length; i++) {
      const b = bricks.current[i];
      if (b.status === 1) {
        if (
          ball.current.x + BALL_RADIUS > b.x &&
          ball.current.x - BALL_RADIUS < b.x + b.width &&
          ball.current.y + BALL_RADIUS > b.y &&
          ball.current.y - BALL_RADIUS < b.y + b.height
        ) {
          ball.current.dy = -ball.current.dy;
          b.status = 0;
          playCollisionSound(true);
          if (b.color === COLORS.RED) {
            setRedBricksCleared((prev) => {
              const next = prev + 1;
              if (next >= 3) setGameState("WIN");
              return next;
            });
          }
        }
      }
    }
  };

  const gameLoop = () => {
    if (gameStateRef.current === "PLAYING") updatePhysics();
    draw();
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  const livesRef = useRef(3);

  const handleLifeLoss = () => {
    setLives((prevLives) => {
      const newLives = prevLives - 1;
      livesRef.current = newLives;

      if (newLives <= 0) {
        setGameState("GAMEOVER");
      } else {
        // Reset ball and paddle
        const canvas = canvasRef.current;
        if (canvas) {
          ball.current = {
            x: canvas.width / 2,
            y: canvas.height - 100, // Move higher up to be safe
            dx: INITIAL_BALL_SPEED * (Math.random() > 0.5 ? 1 : -1),
            dy: -INITIAL_BALL_SPEED,
          };
          paddleX.current = (canvas.width - PADDLE_WIDTH) / 2;
          targetX.current = paddleX.current;
        }
      }
      return newLives;
    });
  };

  const draw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    bricks.current.forEach((b) => {
      if (b.status === 1) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(b.x, b.y, b.width, b.height, 4);
        else ctx.rect(b.x, b.y, b.width, b.height);
        ctx.fill();
        ctx.closePath();
      }
    });
    ctx.beginPath();
    const paddleY = canvas.height - PADDLE_HEIGHT - 5;
    if (ctx.roundRect) ctx.roundRect(paddleX.current, paddleY, PADDLE_WIDTH, PADDLE_HEIGHT, 8);
    else ctx.rect(paddleX.current, paddleY, PADDLE_WIDTH, PADDLE_HEIGHT);
    ctx.fillStyle = "#4d94ff";
    ctx.fill();
    ctx.closePath();
    ctx.beginPath();
    ctx.arc(ball.current.x, ball.current.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "#ff8a80";
    ctx.fill();
    ctx.closePath();

    // Draw effects (Thumbs up)
    effectsRef.current.forEach(e => {
      ctx.globalAlpha = e.life / 60;
      ctx.font = "24px Arial";
      ctx.textAlign = "center";
      ctx.fillText(e.text, e.x, e.y);
      ctx.globalAlpha = 1.0;
    });
  };

  useEffect(() => {
    if (gameState === "PLAYING" || gameState === "COUNTDOWN" || gameState === "PAUSED") {
      requestRef.current = requestAnimationFrame(gameLoop);
    } else { if (requestRef.current) cancelAnimationFrame(requestRef.current); }
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  }, [gameState]);

  useEffect(() => {
    if (gameState === "COUNTDOWN") {
      if (countdown > 0) {
        const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
        return () => clearTimeout(timer);
      } else { setGameState("PLAYING"); setHasStartedBefore(true); }
    }
  }, [gameState, countdown]);

  const handleStart = () => {
    if (!userName.trim()) { alert("이름을 입력해주세요!"); return; }
    initGame();
    if (!hasStartedBefore) { setCountdown(3); setGameState("COUNTDOWN"); }
    else setGameState("PLAYING");
  };

  const handleRestart = () => { setGameState("START"); setHasStartedBefore(false); bricks.current = []; };

  const handleReset = () => {
    initGame();
    setCountdown(3);
    setGameState("COUNTDOWN");
  };

  return (
    <main className="flex flex-col items-center justify-center min-h-screen p-6 bg-[#f8f9fa]">
      <audio ref={bgMusicRef} src="/Hyper_Speed_Run.mp3" loop />
      {gameState === "START" ? (
        <div className="w-full max-w-sm flex flex-col items-center fade-in">
          {/* Mascot Box */}
          <div className="bg-white p-6 rounded-[40px] shadow-2xl shadow-blue-100 mb-10 w-40 h-40 flex items-center justify-center">
            <img src="/torchie.png" alt="Mascot" className="w-full h-full object-contain" />
          </div>

          <h1 className="text-[54px] font-black leading-tight mb-2 text-[#3b59ff] tracking-tight text-center">
            INU BREAKOUT
          </h1>
          <p className="text-[#8e8e93] text-lg font-medium mb-12 text-center">
            부서진 빨간 벽돌 3개를 찾으세요!
          </p>

          <div className="w-full space-y-4">
            <input
              type="text"
              placeholder="사용자 이름을 입력하세요"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full h-20 bg-[#f2f2f7] border-none rounded-3xl text-center text-xl font-bold text-black placeholder:text-[#aeaeb2] focus:ring-4 focus:ring-blue-100 transition-all outline-none"
            />
            <button
              onClick={handleStart}
              className="w-full h-20 bg-[#1d61ff] hover:bg-[#0047ff] text-white rounded-3xl text-xl font-bold flex items-center justify-center gap-3 transition-all shadow-xl shadow-blue-200 active:scale-[0.98]"
            >
              <Play size={24} fill="currentColor" />
              게임 시작
            </button>
          </div>

          <footer className="mt-20 text-gray-400 text-sm font-medium">
            수학과, 202600251, 이다빈
          </footer>
        </div>
      ) : (
        <div className="game-panel fade-in relative">
          <div className="flex justify-between items-center mb-8 px-2">
            <div className="flex gap-4 sm:gap-10">
              <div className="flex flex-col">
                <span className="header-label">Lives</span>
                <div className="header-value flex gap-1 mt-1">{"❤️".repeat(Math.max(0, lives))}</div>
              </div>
              <div className="flex flex-col">
                <span className="header-label">Player</span>
                <span className="header-value">{userName || "d"}</span>
              </div>
              <div className="flex flex-col">
                <span className="header-label">Time</span>
                <span className="header-value text-red-500">{displayTime(time)}</span>
              </div>
              <div className="flex flex-col">
                <span className="header-label">Target</span>
                <span className="header-value flex items-center gap-1">
                  <span className="w-3 h-3 rounded-full bg-[#ff8a80]"></span>
                  <span className="text-green-500">{redBricksCleared}/3</span>
                </span>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setGameState(gameState === "PAUSED" ? "PLAYING" : "PAUSED")} className="icon-btn icon-btn-pause">
                {gameState === "PAUSED" ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
              </button>
              <button onClick={handleReset} className="icon-btn icon-btn-reset bg-orange-100 text-orange-600 hover:bg-orange-200">
                <RotateCcw size={20} strokeWidth={3} />
              </button>
              <button onClick={handleRestart} className="icon-btn icon-btn-close"> <X size={20} strokeWidth={3} /> </button>
            </div>
          </div>
          <div className="bg-white rounded-2xl flex justify-center items-center overflow-hidden w-full max-w-[800px] touch-none">
            <canvas
              ref={canvasRef}
              width={800}
              height={500}
              onMouseMove={handleMouseMove}
              onTouchMove={handleTouchMove}
              onTouchStart={(e) => {
                if (e.cancelable) e.preventDefault();
                handleTouchMove(e as any);
              }}
              className="cursor-none w-full h-auto max-h-[70vh] object-contain"
            />
          </div>
          {gameState === "WIN" && (
            <div className="absolute inset-0 flex flex-col items-center justify-start bg-white z-10 px-8 py-12 overflow-y-auto">
              {/* Mascot Box */}
              <div className="bg-white p-3 rounded-2xl shadow-xl shadow-blue-100 mb-6 w-20 h-20 flex items-center justify-center">
                <img src="/torchie.png" alt="Mascot" className="w-full h-full object-contain" />
              </div>

              <h2 className="text-[34px] font-black text-black mb-10 tracking-tight">PERFECT CLEAR!</h2>

              {/* Performance Card */}
              <div className="w-full max-w-sm bg-[#ebf2ff] rounded-[40px] p-8 flex flex-col items-center mb-10">
                <span className="text-[#3b59ff] font-black text-sm tracking-widest mb-4 uppercase">YOUR PERFORMANCE</span>
                <div className="flex items-center gap-4 text-black">
                  <Clock size={32} className="text-[#3b59ff]" strokeWidth={3} />
                  <span className="text-[48px] font-black">{displayTime(time).replace(':', ' : ')}</span>
                </div>
              </div>

              {/* Hall of Fame */}
              <div className="w-full max-w-sm mb-10">
                <h3 className="flex items-center gap-2 font-black text-[#8e8e93] text-sm tracking-widest mb-4 uppercase">
                  <span>🏆</span> HALL OF FAME
                </h3>
                <div className="space-y-4">
                  {rankings.length > 0 ? rankings.map((r, i) => (
                    <div key={i} className={`flex justify-between items-center p-5 rounded-3xl border border-gray-50 shadow-sm ${i === 0 ? "bg-[#fffdf0]" : "bg-white"}`}>
                      <div className="flex items-center gap-4">
                        <span className={`w-8 h-8 flex items-center justify-center rounded-full text-sm font-bold text-white ${i === 0 ? "bg-orange-500" : i === 1 ? "bg-gray-400" : "bg-orange-400"}`}>
                          {i + 1}
                        </span>
                        <span className="font-bold text-black text-lg truncate max-w-[120px]">{r.name}</span>
                      </div>
                      <span className="font-black text-[#3b59ff] text-lg">{formatRankingTime(r.finishTime)}</span>
                    </div>
                  )) : <p className="text-center text-gray-400 text-sm">기록이 없습니다.</p>}
                </div>
              </div>

              <button
                onClick={handleRestart}
                className="w-full max-w-sm h-16 bg-[#1d61ff] hover:bg-[#0047ff] text-white rounded-2xl text-lg font-bold transition-all shadow-xl shadow-blue-200 active:scale-[0.98] mt-auto"
              >
                메인으로 돌아가기
              </button>
            </div>
          )}
          {gameState === "COUNTDOWN" && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/40 backdrop-blur-[2px] rounded-[40px] z-10">
              <span className="text-9xl font-black text-[#2d3436] animate-pulse">{countdown}</span>
            </div>
          )}
          {gameState === "PAUSED" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 backdrop-blur-md rounded-[40px] z-10">
              <h2 className="text-4xl font-black mb-8">PAUSED</h2>
              <button onClick={() => setGameState("PLAYING")} className="btn-primary w-48 mb-4">계속하기</button>
              <button onClick={handleRestart} className="btn-primary w-48 bg-gray-200 !text-gray-700">메인으로</button>
            </div>
          )}
          {gameState === "GAMEOVER" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 backdrop-blur-md rounded-[40px] z-10">
              <h2 className="text-5xl font-black text-red-500 mb-4">FAILED</h2>
              <p className="text-xl text-gray-500 mb-8">미션에 실패했습니다.</p>
              <button onClick={handleRestart} className="btn-primary w-64 flex items-center justify-center gap-2"><RotateCcw size={20} /> 다시 도전하기</button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
