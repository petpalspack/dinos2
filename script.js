// ==================== AUDIO ====================
const audios = {
    hit: document.getElementById('hit-mp3'),
    miss: document.getElementById('miss-mp3'),
    win: document.getElementById('win-mp3'),
    lose: document.getElementById('lose-mp3'),
    spawn: document.getElementById('spawn-mp3')
};

// ==================== DOM ====================
const elements = {
    titleBar: document.getElementById('title-bar'),
    header: document.getElementById('header'),
    footer: document.getElementById('footer'),
    game: document.getElementById('game'),
    score: document.getElementById('score'),
    timer: document.getElementById('timer'),
    modeBtn: document.getElementById('modeBtn'),
    cancelBtn: document.getElementById('cancelBtn'),
    startBtn: document.getElementById('startBtn'),
    resetBtn: document.getElementById('resetBtn'),
    levelModal: document.getElementById('game-level-modal'),
    modal: document.getElementById('game-over-modal'),
    finalScore: document.getElementById('final-score'),
    scoreMessage: document.getElementById('score-message'),
    modalTitle: document.getElementById('modal-title'),
    playAgainBtn: document.getElementById('playAgainBtn'),
    closeModalBtn: document.getElementById('closeModalBtn')
};

// ==================== CONFIG ====================
const CONFIG = {
    GAME_TIME_MS: 60000, // 60 seconds
    TIME_BONUS_MS: 5000, // +5 seconds for gold eggs
    EGG_POINTS: 10,
    GOLD_CHANCE: 0.15,
    GOLD_POINTS: 25,
    WIN_SCORE: 1000,
    ROCK_PENALTY: 15,
    EGG_EMOJI: '🥚',
    ROCK_EMOJI: '🪨',
    COMET_EMOJI: '☄️',
    PLAYER_SPEED: 550,
    PLAYER_FOLLOW: 0.25,
    DIFFICULTY_RAMP: 25,
    MAX_RAMP: 1500,
    WARN_THRESHOLD_MS: 10000 // Start warning when < 10s left
};

const difficultyConfig = {
    easy: {
        player: '🦕',
        spawnRate: 950,
        slowFall: 5000,
        fastFall: 3800,
        rockChance: 0.10,
        cometChance: 0,
        stunMs: 1500
    },
    medium: {
        player: '🦖',
        spawnRate: 800,
        slowFall: 3800,
        fastFall: 2800,
        rockChance: 0.18,
        cometChance: 0,
        stunMs: 1800
    },
    hard: {
        player: '🐓',
        spawnRate: 680,
        slowFall: 3000,
        fastFall: 2100,
        rockChance: 0.20,
        cometChance: 0.08,
        stunMs: 2000
    }
};

let difficultyLevel = 'easy';

// ==================== STATE ====================
const keys = { left: false, right: false };

let state = {
    running: false,
    score: 0,
    gameTime: CONFIG.GAME_TIME_MS, // ms remaining
    spawned: 0,
    wipeout: false,
    spawnTimer: null,
    timerInterval: null,
    rafId: null,
    playerEl: null,
    playerX: 0,
    targetX: 0,
    stunUntil: 0,
    activeItems: [],
    lastFrame: 0,
    shiftInterval: null,
    dragging: false
};

// ==================== ORIENTATION CHECK ====================
function checkOrientation() {
    const hasWarning = document.getElementById('orientation-warning');

    if (window.innerWidth <= window.innerHeight) {
        if (!hasWarning) {
            const warning = document.createElement('div');
            warning.id = 'orientation-warning';
            warning.innerHTML = '<p>⚠️ Please rotate your device to landscape mode and refresh or reopen app to play!</p>';
            warning.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:#000;display:flex;justify-content:center;align-items:center;font-size:1.5rem;z-index:9999;text-align:center;padding:2rem;';
            document.body.appendChild(warning);
        }
    } else if (hasWarning) {
        hasWarning.remove();
    }
}

checkOrientation();
window.addEventListener('resize', checkOrientation);

// ==================== HEADER/FOOTER ANIMATION ====================
function shiftHeaderRight() {
    const segments = elements.header.querySelectorAll('.segment');
    if (segments.length < 2) return;
    elements.header.appendChild(segments[0]);
}

function shiftFooterLeft() {
    const segments = elements.footer.querySelectorAll('.segment');
    if (segments.length < 2) return;
    elements.footer.insertBefore(segments[segments.length - 1], elements.footer.firstChild);
}

function startShifting() {
    if (state.shiftInterval) return;
    state.shiftInterval = setInterval(function() {
        shiftHeaderRight();
        shiftFooterLeft();
    }, 2000);
}

function stopShifting() {
    if (state.shiftInterval) {
        clearInterval(state.shiftInterval);
        state.shiftInterval = null;
    }
}

startShifting();

// ==================== AUDIO HELPERS ====================
function playAudio(audioKey) {
    const audio = audios[audioKey];
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.play().catch(function() {});
    }
}

function pauseAllAudios() {
    Object.values(audios).forEach(function(audio) {
        audio.pause();
        audio.currentTime = 0;
    });
}

// ==================== SCORING ====================
function updateScoreDisplay() {
    elements.score.textContent = state.score;
}

function flashScore(directionClass) {
    elements.score.classList.remove('score-increase', 'score-decrease');
    void elements.score.offsetWidth; // force reflow so animation restarts
    elements.score.classList.add(directionClass);
}

function updateTimerDisplay() {
    const seconds = Math.ceil(state.gameTime / 1000);
    elements.timer.textContent = seconds;

    if (state.gameTime <= CONFIG.WARN_THRESHOLD_MS) {
        elements.timer.classList.add('warning');
    } else {
        elements.timer.classList.remove('warning');
    }
}

function startTimer() {
    if (state.timerInterval) clearInterval(state.timerInterval);

    state.lastTick = Date.now();
    updateTimerDisplay();

    state.timerInterval = setInterval(function() {
        if (!state.running) return;

        const elapsed = Date.now() - state.lastTick;
        state.gameTime -= elapsed;
        state.lastTick = Date.now();

        if (state.gameTime <= 0) {
            state.gameTime = 0;
            updateTimerDisplay();
            endGame();
        } else {
            updateTimerDisplay();
        }
    }, 100); // Check every 100ms for smooth timer
}

function stopTimer() {
    if (state.timerInterval) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
    }
}

// ==================== PLAYER ====================
function createPlayer() {
    const diff = difficultyConfig[difficultyLevel];
    const el = document.createElement('div');
    el.className = 'player-dino';
    el.textContent = diff.player;
    elements.game.appendChild(el);

    const gameWidth = elements.game.clientWidth;
    state.playerEl = el;
    state.playerX = gameWidth / 2;
    state.targetX = gameWidth / 2;
    el.style.left = state.playerX + 'px';
}

function updatePlayer(dt) {
    const el = state.playerEl;
    if (!el) return;

    if (Date.now() < state.stunUntil) {
        el.classList.add('stunned');
        return; // frozen while stunned
    }
    el.classList.remove('stunned');

    const speed = CONFIG.PLAYER_SPEED * dt / 1000;
    if (keys.left) state.targetX -= speed;
    if (keys.right) state.targetX += speed;

    const gameWidth = elements.game.clientWidth;
    const half = el.offsetWidth / 2 || 30;
    state.targetX = Math.max(half, Math.min(gameWidth - half, state.targetX));

    state.playerX += (state.targetX - state.playerX) * Math.min(1, CONFIG.PLAYER_FOLLOW * dt / 16.7);
    el.style.left = state.playerX + 'px';
}

// ==================== ITEM SPAWNING ====================
function pickKind() {
    const diff = difficultyConfig[difficultyLevel];
    const roll = Math.random();
    if (roll < diff.cometChance) return 'comet';
    if (roll < diff.cometChance + diff.rockChance) return 'rock';
    return 'egg';
}

function spawnItem() {
    const diff = difficultyConfig[difficultyLevel];
    const item = document.createElement('span');
    item.className = 'falling-food';
    item.dataset.caught = 'false';

    let kind = pickKind();
    if (kind === 'egg') {
        const isGold = Math.random() < CONFIG.GOLD_CHANCE;
        item.dataset.kind = isGold ? 'bonus' : 'good';
        item.textContent = CONFIG.EGG_EMOJI;
        item.dataset.points = isGold ? CONFIG.GOLD_POINTS : CONFIG.EGG_POINTS;
    } else if (kind === 'rock') {
        item.dataset.kind = 'bad';
        item.textContent = CONFIG.ROCK_EMOJI;
    } else {
        item.dataset.kind = 'comet';
        item.textContent = CONFIG.COMET_EMOJI;
    }

    // Speed ramps up as more items have spawned
    const ramp = Math.min(state.spawned * CONFIG.DIFFICULTY_RAMP, CONFIG.MAX_RAMP);
    let fallMs = (diff.fastFall + Math.random() * (diff.slowFall - diff.fastFall)) - ramp;
    fallMs = Math.max(1200, fallMs);
    if (item.dataset.kind === 'comet') {
        fallMs = Math.max(900, fallMs * 0.75); // comets streak in faster
    }
    item.style.setProperty('--fall-ms', fallMs + 'ms');

    // Random horizontal position (roughly 3rem wide)
    const gameWidth = elements.game.clientWidth;
    const left = Math.random() * Math.max(0, gameWidth - 48);
    item.style.left = left + 'px';

    // What happens when the item lands without being caught?
    item.addEventListener('animationend', function(e) {
        if (e.animationName !== 'fall') return; // ignore sparkle/cometSpin
        if (item.dataset.caught === 'true') return;

        removeFromActive(item);
        item.remove();

        if (item.dataset.kind === 'good' || item.dataset.kind === 'bonus') {
            // An egg hit the ground: that's a miss
            //state.misses++;
            //state.score -= CONFIG.MISS_PENALTY;
            flashScore('score-decrease');
            playAudio('miss');
            //updateScoreDisplay();

            /*if (state.misses >= CONFIG.MAX_MISSES) {
                endGame();
            }
                */
        }
        // Rocks and comets landing is a good thing: no penalty
    });

    state.activeItems.push(item);
    state.spawned++;
    elements.game.appendChild(item);
    playAudio('spawn');
}

// ==================== COLLISIONS ====================
function removeFromActive(item) {
    const idx = state.activeItems.indexOf(item);
    if (idx !== -1) state.activeItems.splice(idx, 1);
}

function checkCollisions() {
    const playerEl = state.playerEl;
    if (!playerEl) return;

    const pr = playerEl.getBoundingClientRect();

    for (let i = state.activeItems.length - 1; i >= 0; i--) {
        const item = state.activeItems[i];
        if (item.dataset.caught === 'true') continue;

        const r = item.getBoundingClientRect();
        if (r.bottom < pr.top || r.top > pr.bottom + 24) continue; // not at player depth yet

        const centerX = r.left + r.width / 2;
        if (centerX >= pr.left - 8 && centerX <= pr.right + 8) {
            handleCatch(item, i);
        }
    }
}

function handleCatch(item, index) {
    item.dataset.caught = 'true';
    state.activeItems.splice(index, 1);

    if (item.dataset.kind === 'comet') {
        wipeOut(item);
        return;
    }

    if (item.dataset.kind === 'bad') {
        // Rock: score penalty + stun
        state.score -= CONFIG.ROCK_PENALTY;
        state.stunUntil = Date.now() + difficultyConfig[difficultyLevel].stunMs;
        item.classList.add('caught-bad');
        playAudio('miss');
        flashScore('score-decrease');
    } else {
        // Egg (regular or bonus/gold)
        const points = parseInt(item.dataset.points, 10);
        state.score += points;

        // Time bonus for gold eggs only
        if (item.dataset.kind === 'bonus') {
            state.gameTime += CONFIG.TIME_BONUS_MS;
            // Optional: cap the timer so it doesn't get too generous
            if (state.gameTime > CONFIG.GAME_TIME_MS * 2) {
                state.gameTime = CONFIG.GAME_TIME_MS * 2;
            }
        }

        item.classList.add('caught-good');
        playAudio('hit');
        flashScore('score-increase');
    }

    updateScoreDisplay();
    setTimeout(function() { item.remove(); }, 300);
}

function wipeOut(item) {
    if (item) {
        item.classList.add('caught-bad');
        setTimeout(function() { item.remove(); }, 300);
    }
    playAudio('lose');
    state.score = 0; // all points lost
    state.wipeout = true; // special game-over message
    updateScoreDisplay();
    endGame();
}

// ==================== GAME LOOP ====================
function gameLoop(now) {
    if (!state.running) return;
    const dt = Math.min(50, now - state.lastFrame);
    state.lastFrame = now;

    updatePlayer(dt);
    checkCollisions();

    state.rafId = requestAnimationFrame(gameLoop);
}

// ==================== GAME FLOW ====================
function startGame() {
    hideLevelModal();
    pauseAllAudios();

    const selected = document.querySelector('input[name="game_difficulty"]:checked');
    difficultyLevel = selected ? selected.value : 'easy';

    const keepShift = state.shiftInterval;
    state = {
        running: true,
        score: 0,
        gameTime: CONFIG.GAME_TIME_MS,
        spawned: 0,
        wipeout: false,
        spawnTimer: null,
        timerInterval: null,
        rafId: null,
        playerEl: null,
        playerX: 0,
        targetX: 0,
        stunUntil: 0,
        activeItems: [],
        lastFrame: 0,
        lastTick: 0,
        shiftInterval: keepShift,
        dragging: false
    };

    stopShifting();
    //if (elements.titleBar) elements.titleBar.classList.add('hidden');

    elements.score.textContent = '0';
    updateTimerDisplay();

    elements.modeBtn.disabled = true;
    elements.resetBtn.disabled = false;

    createPlayer();
    startTimer();

    const initialDelay = 500 + Math.random() * 800;
    state.spawnTimer = setTimeout(function() {
        spawnItem();
        state.spawnTimer = setInterval(spawnItem, difficultyConfig[difficultyLevel].spawnRate);
    }, initialDelay);

    state.lastFrame = performance.now();
    state.rafId = requestAnimationFrame(gameLoop);
}




function endGame() {
    state.running = false;

    if (state.rafId) {
        cancelAnimationFrame(state.rafId);
        state.rafId = null;
    }
    if (state.spawnTimer) {
        clearTimeout(state.spawnTimer);
        clearInterval(state.spawnTimer);
        state.spawnTimer = null;
    }
    stopTimer();

    // Clean up items and player
    state.activeItems.forEach(function(item) { item.remove(); });
    state.activeItems = [];
    if (state.playerEl) {
        state.playerEl.remove();
        state.playerEl = null;
    }

    showModal();

    elements.modeBtn.disabled = false;
    elements.resetBtn.disabled = true;
    //if (elements.titleBar) elements.titleBar.classList.remove('hidden');

    startShifting();
}

// Updated modal messages
function showModal() {
    if (!elements.modal) return;

    elements.finalScore.textContent = state.score;

    if (state.wipeout) {
        elements.modalTitle.textContent = '☄️ Comet Strike! ☄️';
        elements.scoreMessage.textContent = 'The comet wiped out all your points!';
        elements.scoreMessage.className = 'score-message fail';
        playAudio('lose');
    } else if (state.score >= CONFIG.WIN_SCORE) {
        elements.modalTitle.textContent = '🎉 Amazing Run! 🎉';
        elements.scoreMessage.textContent = "You're an egg-catching master!";
        elements.scoreMessage.className = 'score-message success';
        playAudio('win');
    } else {
        elements.modalTitle.textContent = "⏰ Game Over! ⏰";
        elements.scoreMessage.textContent = "Great Job! Try to beat your score!";
        elements.scoreMessage.className = 'score-message attempt';
        playAudio('lose');
    }

    elements.modal.style.display = 'flex';
    requestAnimationFrame(function() {
        elements.modal.classList.add('active');
        elements.modal.style.opacity = '1';
        elements.modal.style.visibility = 'visible';
    });

    if (elements.playAgainBtn) elements.playAgainBtn.focus();
}


function hideModal() {
    elements.modal.classList.remove('active');
    setTimeout(function() {
        elements.modal.style.display = 'none';
        elements.modal.style.opacity = '0';
        elements.modal.style.visibility = 'hidden';
    }, 300);
}

function showLevelModal() {
    pauseAllAudios();

    elements.levelModal.style.display = 'flex';
    requestAnimationFrame(function() {
        elements.levelModal.classList.add('active');
        elements.levelModal.style.opacity = '1';
        elements.levelModal.style.visibility = 'visible';
    });

    const firstRadio = elements.levelModal.querySelector('input[type="radio"]');
    if (firstRadio) firstRadio.focus();
}

function hideLevelModal() {
    elements.levelModal.classList.remove('active');
    setTimeout(function() {
        elements.levelModal.style.display = 'none';
        elements.levelModal.style.opacity = '0';
        elements.levelModal.style.visibility = 'hidden';
    }, 300);
}

// ==================== INPUT: DRAG / POINTER ====================
function setTargetFromPointer(e) {
    const rect = elements.game.getBoundingClientRect();
    state.targetX = e.clientX - rect.left;
}

elements.game.addEventListener('pointerdown', function(e) {
    if (!state.running) return;
    state.dragging = true;
    setTargetFromPointer(e);
});

elements.game.addEventListener('pointermove', function(e) {
    if (!state.running || !state.dragging) return;
    setTargetFromPointer(e);
});

window.addEventListener('pointerup', function() {
    state.dragging = false;
});

window.addEventListener('pointercancel', function() {
    state.dragging = false;
});

// ==================== INPUT: KEYBOARD ====================
window.addEventListener('keydown', function(e) {
    if (!state.running) return;
    if (e.key === 'ArrowLeft') keys.left = true;
    if (e.key === 'ArrowRight') keys.right = true;
});

window.addEventListener('keyup', function(e) {
    if (e.key === 'ArrowLeft') keys.left = false;
    if (e.key === 'ArrowRight') keys.right = false;
});

// ==================== EVENT LISTENERS ====================
elements.startBtn.addEventListener('click', startGame);
elements.resetBtn.addEventListener('click', endGame);
elements.modeBtn.addEventListener('click', showLevelModal);
elements.cancelBtn.addEventListener('click', hideLevelModal);

if (elements.playAgainBtn) {
    elements.playAgainBtn.addEventListener('click', function() {
        hideModal();
        setTimeout(showLevelModal, 300);
    });
}

if (elements.closeModalBtn) {
    elements.closeModalBtn.addEventListener('click', hideModal);
}

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && elements.modal && elements.modal.classList.contains('active')) {
        hideModal();
    }
});