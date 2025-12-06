// ========================================
// Space Invaders - Hand Tracking Edition
// ========================================

// DOM Elements
const gameCanvas = document.getElementById('gameCanvas');
const ctx = gameCanvas.getContext('2d');
const webcamVideo = document.getElementById('webcam');
const handCanvas = document.getElementById('handCanvas');
const handCtx = handCanvas.getContext('2d');

const startScreen = document.getElementById('startScreen');
const pauseScreen = document.getElementById('pauseScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const victoryScreen = document.getElementById('victoryScreen');

const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const victoryRestartBtn = document.getElementById('victoryRestartBtn');

const scoreDisplay = document.getElementById('score');
const livesDisplay = document.getElementById('lives');
const finalScoreDisplay = document.getElementById('finalScore');
const victoryScoreDisplay = document.getElementById('victoryScore');

const gestureIcon = document.getElementById('gestureIcon');
const gestureText = document.getElementById('gestureText');

// Game Configuration
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;
gameCanvas.width = CANVAS_WIDTH;
gameCanvas.height = CANVAS_HEIGHT;

// Game State
let gameState = 'start'; // start, playing, paused, gameOver, victory
let score = 0;
let lives = 3;
let handX = CANVAS_WIDTH / 2;
let isPointing = false;
let isFist = false;
let lastShotTime = 0;
const SHOT_COOLDOWN = 244; // 20% fewer bullets (was 195)
let fingerAngle = -Math.PI / 2; // Default pointing straight up

// Player
const player = {
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT - 60,
    width: 60,
    height: 40,
    speed: 12,
    color: '#228B22' // Forest green
};

// Bullets
let bullets = [];
const BULLET_SPEED = 18; // 20% faster (was 15)
const BULLET_WIDTH = 4;
const BULLET_HEIGHT = 15;

// Aliens
let aliens = [];
const ALIEN_ROWS = 6;      // Moderate (original: 5, was: 8)
const ALIEN_COLS = 13;     // Fits on screen (original: 11, was: 26)
const ALIEN_WIDTH = 30;    // Moderate size (original: 40, was: 25)
const ALIEN_HEIGHT = 24;   // Moderate size (original: 30, was: 20)
const ALIEN_PADDING = 8;   // Moderate padding (original: 10, was: 6)
const ALIEN_TOP_OFFSET = 50;
let alienDirection = 1;
let alienSpeed = 0.8;      // Moderate speed (original: 1, was: 0.6)
let alienDropAmount = 20;  // Moderate drop (original: 20, was: 30)

// Alien Bombs
let bombs = [];
const BOMB_SPEED = 7.2; // 20% faster (was 6)
const BOMB_CHANCE = 0.0015; // 50% fewer bombs (was 0.003)

// Particles (explosions)
let particles = [];

// Stars background
let stars = [];
for (let i = 0; i < 100; i++) {
    stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        size: Math.random() * 2 + 0.5,
        speed: Math.random() * 0.5 + 0.1,
        opacity: Math.random()
    });
}

// Initialize Aliens
function initAliens() {
    aliens = [];
    const totalWidth = ALIEN_COLS * (ALIEN_WIDTH + ALIEN_PADDING) - ALIEN_PADDING;
    const startX = (CANVAS_WIDTH - totalWidth) / 2;

    for (let row = 0; row < ALIEN_ROWS; row++) {
        for (let col = 0; col < ALIEN_COLS; col++) {
            aliens.push({
                x: startX + col * (ALIEN_WIDTH + ALIEN_PADDING),
                y: ALIEN_TOP_OFFSET + row * (ALIEN_HEIGHT + ALIEN_PADDING),
                width: ALIEN_WIDTH,
                height: ALIEN_HEIGHT,
                row: row,
                alive: true
            });
        }
    }

    alienDirection = 1;
    // Don't reset alienSpeed here - use the configured value at top of file
}

// ========================================
// Hand Tracking with MediaPipe
// ========================================

let hands;
let camera;

async function initHandTracking() {
    hands = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`;
        }
    });

    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.5
    });

    hands.onResults(onHandResults);

    // Set up webcam
    camera = new Camera(webcamVideo, {
        onFrame: async () => {
            await hands.send({ image: webcamVideo });
        },
        width: 640,
        height: 480
    });

    await camera.start();

    // Set hand canvas dimensions
    handCanvas.width = webcamVideo.videoWidth || 640;
    handCanvas.height = webcamVideo.videoHeight || 480;
}

function onHandResults(results) {
    // Clear hand canvas
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];

        // Draw hand landmarks
        drawHandLandmarks(landmarks);

        // Get wrist position for ship control (landmark 0 is wrist)
        // Mirror the x position since webcam is mirrored
        handX = (1 - landmarks[0].x) * CANVAS_WIDTH;

        // Detect gestures
        detectGestures(landmarks);
    } else {
        gestureIcon.textContent = '✋';
        gestureText.textContent = 'Show your hand';
        isPointing = false;
        isFist = false;
    }
}

function drawHandLandmarks(landmarks) {
    // Draw connections
    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
        [0, 5], [5, 6], [6, 7], [7, 8],       // Index
        [0, 9], [9, 10], [10, 11], [11, 12], // Middle
        [0, 13], [13, 14], [14, 15], [15, 16], // Ring
        [0, 17], [17, 18], [18, 19], [19, 20], // Pinky
        [5, 9], [9, 13], [13, 17]              // Palm
    ];

    handCtx.strokeStyle = '#00f5ff';
    handCtx.lineWidth = 2;

    connections.forEach(([i, j]) => {
        const start = landmarks[i];
        const end = landmarks[j];
        handCtx.beginPath();
        handCtx.moveTo(start.x * handCanvas.width, start.y * handCanvas.height);
        handCtx.lineTo(end.x * handCanvas.width, end.y * handCanvas.height);
        handCtx.stroke();
    });

    // Draw landmark points
    landmarks.forEach((landmark, index) => {
        const x = landmark.x * handCanvas.width;
        const y = landmark.y * handCanvas.height;

        handCtx.beginPath();
        handCtx.arc(x, y, index === 8 ? 6 : 4, 0, Math.PI * 2);
        handCtx.fillStyle = index === 8 ? '#ff00ff' : '#00f5ff';
        handCtx.fill();
    });
}

function detectGestures(landmarks) {
    // Finger tip indices: thumb=4, index=8, middle=12, ring=16, pinky=20
    // Finger pip/knuckle indices: thumb=3, index=6, middle=10, ring=14, pinky=18

    const indexTip = landmarks[8];
    const indexPip = landmarks[6];
    const indexMcp = landmarks[5]; // Index finger base (knuckle)
    const middleTip = landmarks[12];
    const middlePip = landmarks[10];
    const ringTip = landmarks[16];
    const ringPip = landmarks[14];
    const pinkyTip = landmarks[20];
    const pinkyPip = landmarks[18];
    const thumbTip = landmarks[4];
    const thumbIp = landmarks[3];
    const wrist = landmarks[0];

    // Check if finger is extended (tip is above pip in y, accounting for hand orientation)
    const indexExtended = indexTip.y < indexPip.y - 0.02;
    const middleExtended = middleTip.y < middlePip.y - 0.02;
    const ringExtended = ringTip.y < ringPip.y - 0.02;
    const pinkyExtended = pinkyTip.y < pinkyPip.y - 0.02;

    // Pointing gesture: only index finger extended
    const wasPointing = isPointing;
    isPointing = indexExtended && !middleExtended && !ringExtended && !pinkyExtended;

    // Calculate finger pointing angle when pointing
    if (isPointing) {
        // Get horizontal offset between fingertip and knuckle
        // Negate to mirror - so pointing left (from user's view) shoots left
        const dx = -(indexTip.x - indexMcp.x); // MIRRORED for user's perspective

        // Map the horizontal offset to an angle
        // Scale factor to convert finger offset to radians (tune this for sensitivity)
        const sensitivity = 4.0;
        let targetAngle = -Math.PI / 2 + (dx * sensitivity);

        // Clamp to reasonable range: -120 to -60 degrees (shoot left-up to right-up)
        const minAngle = -Math.PI * 2 / 3;  // -120 degrees (shooting left)
        const maxAngle = -Math.PI * 1 / 3;  // -60 degrees (shooting right)
        targetAngle = Math.max(minAngle, Math.min(maxAngle, targetAngle));

        // Smooth the angle transition
        fingerAngle = fingerAngle * 0.7 + targetAngle * 0.3;
    }

    // Fist gesture: all fingers curled
    const allFingersCurled = !indexExtended && !middleExtended && !ringExtended && !pinkyExtended;
    const wasFist = isFist;
    isFist = allFingersCurled && (thumbTip.x > thumbIp.x || thumbTip.y > wrist.y);

    // Update gesture indicator with angle info
    if (isPointing) {
        const angleDegrees = Math.round((fingerAngle * 180 / Math.PI) + 90); // Convert to degrees relative to straight up
        gestureIcon.textContent = '👆';
        gestureText.textContent = `FIRING! ${angleDegrees > 0 ? '+' : ''}${angleDegrees}°`;
    } else if (isFist) {
        gestureIcon.textContent = '✊';
        gestureText.textContent = 'Paused';
    } else {
        gestureIcon.textContent = '✋';
        gestureText.textContent = 'Moving...';
    }

    // Handle pause toggle
    if (isFist && !wasFist && gameState === 'playing') {
        gameState = 'paused';
        pauseScreen.classList.remove('hidden');
    } else if (!isFist && wasFist && gameState === 'paused') {
        gameState = 'playing';
        pauseScreen.classList.add('hidden');
    }
}

// ========================================
// Game Logic
// ========================================

function shoot() {
    const now = Date.now();
    if (now - lastShotTime < SHOT_COOLDOWN) return;

    lastShotTime = now;

    // Calculate bullet velocity based on finger angle
    const speed = BULLET_SPEED;
    const vx = Math.cos(fingerAngle) * speed;
    const vy = Math.sin(fingerAngle) * speed;

    bullets.push({
        x: player.x + player.width / 2 - BULLET_WIDTH / 2,
        y: player.y,
        width: BULLET_WIDTH,
        height: BULLET_HEIGHT,
        vx: vx,
        vy: vy,
        angle: fingerAngle
    });
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 15; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 8,
            size: Math.random() * 4 + 2,
            color: color,
            life: 1
        });
    }
}

function updatePlayer() {
    // Smooth movement towards hand position
    const targetX = handX - player.width / 2;
    player.x += (targetX - player.x) * 0.15;

    // Keep player in bounds
    player.x = Math.max(0, Math.min(CANVAS_WIDTH - player.width, player.x));
}

function updateBullets() {
    bullets = bullets.filter(bullet => {
        // Use directional velocity
        bullet.x += bullet.vx;
        bullet.y += bullet.vy;
        // Remove if off screen (any direction)
        return bullet.y > -bullet.height &&
            bullet.y < CANVAS_HEIGHT &&
            bullet.x > -bullet.width &&
            bullet.x < CANVAS_WIDTH;
    });
}

function updateAliens() {
    let hitEdge = false;
    let minX = CANVAS_WIDTH, maxX = 0;

    aliens.forEach(alien => {
        if (!alien.alive) return;
        if (alien.x < minX) minX = alien.x;
        if (alien.x + alien.width > maxX) maxX = alien.x + alien.width;
    });

    if (maxX >= CANVAS_WIDTH - 10 || minX <= 10) {
        hitEdge = true;
    }

    if (hitEdge) {
        alienDirection *= -1;
        aliens.forEach(alien => {
            if (alien.alive) {
                alien.y += alienDropAmount;
            }
        });
    }

    // Speed increases as fewer aliens remain (reduced scaling for more aliens)
    const aliveCount = aliens.filter(a => a.alive).length;
    const totalAliens = ALIEN_ROWS * ALIEN_COLS;
    const speedMultiplier = 1 + ((totalAliens - aliveCount) / totalAliens) * 1.5; // Max 2.5x at end

    aliens.forEach(alien => {
        if (alien.alive) {
            alien.x += alienDirection * alienSpeed * speedMultiplier;

            // Random bomb drop
            if (Math.random() < BOMB_CHANCE) {
                bombs.push({
                    x: alien.x + alien.width / 2 - 3,
                    y: alien.y + alien.height,
                    width: 6,
                    height: 12
                });
            }

            // Check if aliens reached player
            if (alien.y + alien.height >= player.y) {
                gameOver();
            }
        }
    });
}

function updateBombs() {
    bombs = bombs.filter(bomb => {
        bomb.y += BOMB_SPEED;
        return bomb.y < CANVAS_HEIGHT;
    });
}

function updateParticles() {
    particles = particles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.02;
        p.vx *= 0.98;
        p.vy *= 0.98;
        return p.life > 0;
    });
}

function updateStars() {
    stars.forEach(star => {
        star.y += star.speed;
        star.opacity = 0.3 + Math.sin(Date.now() * 0.003 + star.x) * 0.3;
        if (star.y > CANVAS_HEIGHT) {
            star.y = 0;
            star.x = Math.random() * CANVAS_WIDTH;
        }
    });
}

function checkCollisions() {
    // Bullet vs Alien
    bullets.forEach((bullet, bi) => {
        aliens.forEach(alien => {
            if (!alien.alive) return;
            if (rectCollision(bullet, alien)) {
                alien.alive = false;
                bullets.splice(bi, 1);
                score += (ALIEN_ROWS - alien.row) * 10 + 10;
                updateScore();
                createExplosion(alien.x + alien.width / 2, alien.y + alien.height / 2, getAlienColor(alien.row));
            }
        });
    });

    // Bomb vs Player
    bombs.forEach((bomb, bi) => {
        if (rectCollision(bomb, player)) {
            bombs.splice(bi, 1);
            loseLife();
            createExplosion(player.x + player.width / 2, player.y, '#00f5ff');
        }
    });

    // Check victory
    if (aliens.every(a => !a.alive)) {
        victory();
    }
}

function rectCollision(a, b) {
    return a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
}

function loseLife() {
    lives--;
    updateLivesDisplay();
    if (lives <= 0) {
        gameOver();
    }
}

function updateScore() {
    scoreDisplay.textContent = score;
}

function updateLivesDisplay() {
    const hearts = livesDisplay.querySelectorAll('.life');
    hearts.forEach((heart, i) => {
        heart.classList.toggle('lost', i >= lives);
    });
}

function gameOver() {
    gameState = 'gameOver';
    finalScoreDisplay.textContent = score;
    gameOverScreen.classList.remove('hidden');
}

function victory() {
    gameState = 'victory';
    victoryScoreDisplay.textContent = score;
    victoryScreen.classList.remove('hidden');
}

function startGame() {
    gameState = 'playing';
    score = 0;
    lives = 3;
    bullets = [];
    bombs = [];
    particles = [];

    initAliens();
    updateScore();
    updateLivesDisplay();

    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    victoryScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
}

// ========================================
// Rendering
// ========================================

function getAlienColor(row) {
    // Nature-inspired leaf green color scheme with soft pinks
    const colors = ['#228B22', '#90EE90', '#6B8E23', '#8FBC8F', '#FFB6C1'];
    return colors[row % colors.length];
}

function drawPlayer() {
    ctx.save();

    // Ship body
    ctx.fillStyle = player.color;
    ctx.shadowColor = player.color;
    ctx.shadowBlur = 20;

    ctx.beginPath();
    ctx.moveTo(player.x + player.width / 2, player.y);
    ctx.lineTo(player.x + player.width, player.y + player.height);
    ctx.lineTo(player.x + player.width * 0.75, player.y + player.height * 0.7);
    ctx.lineTo(player.x + player.width * 0.25, player.y + player.height * 0.7);
    ctx.lineTo(player.x, player.y + player.height);
    ctx.closePath();
    ctx.fill();

    // Cockpit
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(player.x + player.width / 2, player.y + player.height * 0.4, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawBullets() {
    bullets.forEach(bullet => {
        ctx.save();

        // Move to bullet center and rotate
        const centerX = bullet.x + bullet.width / 2;
        const centerY = bullet.y + bullet.height / 2;

        ctx.translate(centerX, centerY);
        ctx.rotate(bullet.angle + Math.PI / 2); // Add 90 degrees since bullet shape points up by default

        // Draw bullet (centered at origin)
        ctx.fillStyle = '#32CD32'; // Lime green bullets
        ctx.shadowColor = '#32CD32';
        ctx.shadowBlur = 10;

        ctx.fillRect(-bullet.width / 2, -bullet.height / 2, bullet.width, bullet.height);

        ctx.restore();
    });

    ctx.shadowBlur = 0;
}

function drawAlien(alien) {
    if (!alien.alive) return;

    const color = getAlienColor(alien.row);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 15;

    const x = alien.x;
    const y = alien.y;
    const w = alien.width;
    const h = alien.height;

    // Alien body (pixelated style)
    ctx.beginPath();

    // Top
    ctx.moveTo(x + w * 0.3, y);
    ctx.lineTo(x + w * 0.7, y);

    // Right side
    ctx.lineTo(x + w * 0.7, y + h * 0.2);
    ctx.lineTo(x + w * 0.9, y + h * 0.2);
    ctx.lineTo(x + w * 0.9, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.8);
    ctx.lineTo(x + w * 0.8, y + h * 0.8);
    ctx.lineTo(x + w * 0.8, y + h);
    ctx.lineTo(x + w * 0.6, y + h);
    ctx.lineTo(x + w * 0.6, y + h * 0.8);

    // Bottom middle
    ctx.lineTo(x + w * 0.4, y + h * 0.8);
    ctx.lineTo(x + w * 0.4, y + h);
    ctx.lineTo(x + w * 0.2, y + h);
    ctx.lineTo(x + w * 0.2, y + h * 0.8);

    // Left side
    ctx.lineTo(x, y + h * 0.8);
    ctx.lineTo(x, y + h * 0.5);
    ctx.lineTo(x + w * 0.1, y + h * 0.5);
    ctx.lineTo(x + w * 0.1, y + h * 0.2);
    ctx.lineTo(x + w * 0.3, y + h * 0.2);

    ctx.closePath();
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 5;
    ctx.fillRect(x + w * 0.25, y + h * 0.35, w * 0.15, h * 0.2);
    ctx.fillRect(x + w * 0.6, y + h * 0.35, w * 0.15, h * 0.2);

    ctx.shadowBlur = 0;
}

function drawBombs() {
    ctx.fillStyle = '#FFB6C1'; // Light pink bombs
    ctx.shadowColor = '#FFB6C1';
    ctx.shadowBlur = 10;

    bombs.forEach(bomb => {
        ctx.beginPath();
        ctx.moveTo(bomb.x + bomb.width / 2, bomb.y);
        ctx.lineTo(bomb.x + bomb.width, bomb.y + bomb.height * 0.3);
        ctx.lineTo(bomb.x + bomb.width * 0.7, bomb.y + bomb.height);
        ctx.lineTo(bomb.x + bomb.width * 0.3, bomb.y + bomb.height);
        ctx.lineTo(bomb.x, bomb.y + bomb.height * 0.3);
        ctx.closePath();
        ctx.fill();
    });

    ctx.shadowBlur = 0;
}

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
}

function drawStars() {
    stars.forEach(star => {
        ctx.globalAlpha = star.opacity;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

function draw() {
    // Clear canvas
    ctx.fillStyle = 'rgba(5, 5, 16, 1)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw background
    drawStars();

    if (gameState === 'playing' || gameState === 'paused') {
        drawPlayer();
        drawBullets();
        aliens.forEach(drawAlien);
        drawBombs();
        drawParticles();
    }
}

// ========================================
// Game Loop
// ========================================

function gameLoop() {
    if (gameState === 'playing') {
        updatePlayer();
        updateBullets();
        updateAliens();
        updateBombs();
        updateParticles();
        checkCollisions();

        // Auto-shoot when pointing
        if (isPointing) {
            shoot();
        }
    }

    updateStars();
    draw();

    requestAnimationFrame(gameLoop);
}

// ========================================
// Event Listeners
// ========================================

startBtn.addEventListener('click', async () => {
    try {
        await initHandTracking();
        startGame();
    } catch (error) {
        console.error('Failed to initialize hand tracking:', error);
        alert('Failed to access webcam. Please ensure you have a webcam connected and grant permission when prompted.');
    }
});

restartBtn.addEventListener('click', startGame);
victoryRestartBtn.addEventListener('click', startGame);

// Keyboard fallback controls
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        if (gameState === 'start') {
            startBtn.click();
        } else if (gameState === 'playing') {
            shoot();
        } else if (gameState === 'gameOver' || gameState === 'victory') {
            startGame();
        }
    }

    if (e.code === 'Escape' && gameState === 'playing') {
        gameState = 'paused';
        pauseScreen.classList.remove('hidden');
    } else if (e.code === 'Escape' && gameState === 'paused') {
        gameState = 'playing';
        pauseScreen.classList.add('hidden');
    }

    // Arrow key fallback
    if (gameState === 'playing') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            handX = Math.max(player.width / 2, handX - 30);
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            handX = Math.min(CANVAS_WIDTH - player.width / 2, handX + 30);
        }
    }
});

// Start the game loop
gameLoop();
