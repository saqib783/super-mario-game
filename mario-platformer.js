class MainScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MainScene' });

        this.score = 0;
        this.coins = 0;
        this.lives = 3;

        this.isGameOver = false;

        this.goalReached = false;
        this.levelComplete = false;

        // Idle/dance
        this.idleMs = 0;
        this.isDancing = false;

        // Jump (variable height)
        this.jumpHoldMs = 0;
        this.jumpMaxHoldMs = 170;
        this.jumpVelocity = 360;
        // Frame-rate independent: this is applied per second using delta time.
        this.jumpBoostPerSecond = 720;
        this.jumpCutMultiplier = 0.45;

        // Falling tweaks (frame-rate independent)
        this.extraFallAccel = 900;
        this.maxFallSpeed = 920;

        // Coyote time + buffer
        this.coyoteMs = 90;
        this.coyoteTimer = 0;
        this.jumpBufferMs = 110;
        this.jumpBufferTimer = 0;

        // Audio
        this.audioCtx = null;
        this.musicStarted = false;
        this.musicTimerId = null;

        // Power-up
        this.isPoweredUp = false;
        this.powerUpTimerMs = 0;
        this.baseMaxSpeed = 220;
        this.baseJumpVelocity = 360;

        // Temporary attack power-up (fireball)
        this.canFire = false;
        this.fireCooldownMs = 0;

        // Surprise block rewards
        this.doubleJumpActive = false;
        this.doubleJumpTimerMs = 0;
        this.extraJumpAvailable = false;

        this.speedBoostActive = false;
        this.speedBoostTimerMs = 0;

        this.shieldActive = false;
        this.shieldTimerMs = 0;

        this.attackBoostTimerMs = 0;
        this.meleeCooldownMs = 0;
    }

    preload() {
        // No external assets required. We generate simple textures at runtime.
    }

    create() {
        // Create simple textures (beginner-friendly and reliable)
        this.createTextures();

        this.createBackground();

        // World size (Level 1)
        this.worldWidth = 5200;
        this.worldHeight = 650;
        this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
        this.physics.world.setBoundsCollision(true, true, true, false);

        // Global gravity tuned for Mario-like feel
        this.physics.world.gravity.y = 900;

        // Platforms
        this.platforms = this.physics.add.staticGroup();
        this.movingPlatforms = this.physics.add.group({
            allowGravity: false,
            immovable: true
        });

        this.createLevel1();

        this.goalGroup = this.physics.add.staticGroup();
        this.goal = this.goalGroup.create(5120, this.groundY - 52, 'goal');
        this.goal.refreshBody();

        // Player
        this.player = this.physics.add.sprite(120, 420, 'player');
        this.player.setCollideWorldBounds(false);
        this.player.body.setSize(16, 26, true);
        this.player.setMaxVelocity(260, this.maxFallSpeed);

        // Smooth left/right movement via acceleration + drag
        this.player.setDragX(1200);
        this.player.setAccelerationX(0);

        // Coins
        this.coinsGroup = this.physics.add.staticGroup();
        this.spawnCoins();

        // Bonus reward coins (hidden-ish)
        this.bonusCoinsGroup = this.physics.add.staticGroup();
        this.spawnBonusCoins();

        // Power-up
        this.powerUpsGroup = this.physics.add.staticGroup();
        this.spawnPowerUp();

        // Surprise blocks
        this.surpriseBlocks = this.physics.add.staticGroup();
        this.spawnSurpriseBlocks();

        // Enemies
        this.enemiesGroup = this.physics.add.group();
        this.spawnEnemies();

        // Inputs
        this.cursors = this.input.keyboard.createCursorKeys();
        this.jumpKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.fireKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
        this.specialKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);

        // Fireballs
        this.fireballs = this.physics.add.group({
            allowGravity: true,
            maxSize: 14
        });
        this.meleeHits = this.physics.add.group({
            allowGravity: false,
            maxSize: 10
        });

        // Collisions
        this.physics.add.collider(this.player, this.platforms);
        this.physics.add.collider(this.player, this.movingPlatforms, this.onRideMovingPlatform, null, this);
        this.physics.add.collider(this.movingPlatforms, this.platforms);

        this.physics.add.collider(this.player, this.surpriseBlocks, this.onHitSurpriseBlock, null, this);

        this.physics.add.collider(this.enemiesGroup, this.platforms);
        this.physics.add.collider(this.enemiesGroup, this.movingPlatforms);
        this.physics.add.collider(this.enemiesGroup, this.enemiesGroup);

        this.physics.add.collider(this.fireballs, this.platforms, this.onFireballHitPlatform, null, this);
        this.physics.add.collider(this.fireballs, this.movingPlatforms, this.onFireballHitPlatform, null, this);
        this.physics.add.overlap(this.fireballs, this.enemiesGroup, this.onFireballHitEnemy, null, this);
        this.physics.add.overlap(this.meleeHits, this.enemiesGroup, this.onMeleeHitEnemy, null, this);

        this.physics.add.overlap(this.player, this.coinsGroup, this.onCollectCoin, null, this);
        this.physics.add.overlap(this.player, this.bonusCoinsGroup, this.onCollectBonusCoin, null, this);
        this.physics.add.overlap(this.player, this.powerUpsGroup, this.onCollectPowerUp, null, this);
        this.physics.add.overlap(this.player, this.goalGroup, this.onReachGoal, null, this);
        this.physics.add.collider(this.player, this.enemiesGroup, this.onHitEnemy, null, this);

        // Camera
        this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);
        this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
        this.cameras.main.setDeadzone(140, 120);

        // UI (fixed to camera)
        this.uiScore = this.add.text(10, 10, 'Score: 0', this.uiStyle()).setScrollFactor(0);
        this.uiCoins = this.add.text(10, 40, 'Coins: 0', this.uiStyle()).setScrollFactor(0);
        this.uiLives = this.add.text(10, 70, 'Lives: 3', this.uiStyle()).setScrollFactor(0);
        this.uiPower = this.add.text(10, 100, '', this.uiStyle()).setScrollFactor(0);
        this.uiBuffs = this.add.text(10, 130, '', this.uiStyle()).setScrollFactor(0);

        // Create (but don’t start) audio context; browsers require first input to unlock.
        const unlockAudio = () => {
            this.ensureAudio();
            this.startMusic();
        };
        this.input.once('pointerdown', unlockAudio);
        this.input.keyboard.once('keydown', unlockAudio);
    }

    uiStyle() {
        return {
            fontSize: '18px',
            color: '#ffffff',
            backgroundColor: 'rgba(0,0,0,0.5)',
            padding: { x: 6, y: 4 }
        };
    }

    createTextures() {
        // Player: simple “OG” red+blue character
        this.makeRectTexture('player', 24, 32, 0x000000, 0);
        const g = this.make.graphics({ x: 0, y: 0, add: false });
        g.fillStyle(0xff0000, 1);
        g.fillRect(0, 0, 24, 14);
        g.fillStyle(0x2d6cdf, 1);
        g.fillRect(0, 14, 24, 18);
        g.fillStyle(0xffd1a4, 1);
        g.fillRect(6, 6, 12, 6);
        g.fillStyle(0x000000, 1);
        g.fillRect(6, 8, 3, 3);
        g.fillRect(15, 8, 3, 3);
        g.generateTexture('player', 24, 32);
        g.destroy();

        // Platform
        this.makeRectTexture('platform', 64, 16, 0x3a2a1a, 0x2a1d12);

        // Platform (colorful)
        this.makeRectTexture('platformGreen', 64, 16, 0x2ecc71, 0x1e8449);
        this.makeRectTexture('platformBlue', 64, 16, 0x3498db, 0x1f618d);

        // Coin
        const cg = this.make.graphics({ x: 0, y: 0, add: false });
        cg.fillStyle(0xffd700, 1);
        cg.fillCircle(10, 10, 10);
        cg.lineStyle(2, 0xffa500, 1);
        cg.strokeCircle(10, 10, 9);
        cg.generateTexture('coin', 20, 20);
        cg.destroy();

        // Enemy
        const e1 = this.make.graphics({ x: 0, y: 0, add: false });
        e1.fillStyle(0x8b4513, 1);
        e1.fillRect(0, 0, 22, 18);
        e1.lineStyle(2, 0x3d1f0f, 1);
        e1.strokeRect(1, 1, 20, 16);
        e1.fillStyle(0xffffff, 1);
        e1.fillRect(5, 5, 4, 3);
        e1.fillRect(13, 5, 4, 3);
        e1.fillStyle(0x000000, 1);
        e1.fillRect(6, 6, 2, 1);
        e1.fillRect(14, 6, 2, 1);
        e1.fillStyle(0xffa726, 1);
        e1.fillRect(8, 12, 6, 3);
        e1.generateTexture('enemy', 22, 18);
        e1.destroy();

        // Enemy variants
        const ef = this.make.graphics({ x: 0, y: 0, add: false });
        ef.fillStyle(0xe74c3c, 1);
        ef.fillRect(0, 0, 22, 18);
        ef.lineStyle(2, 0x9b2d20, 1);
        ef.strokeRect(1, 1, 20, 16);
        ef.fillStyle(0xffffff, 1);
        ef.fillTriangle(4, 12, 10, 12, 7, 16);
        ef.fillTriangle(12, 12, 18, 12, 15, 16);
        ef.fillStyle(0x000000, 1);
        ef.fillRect(6, 6, 2, 1);
        ef.fillRect(14, 6, 2, 1);
        ef.generateTexture('enemyFast', 22, 18);
        ef.destroy();
        const ej = this.make.graphics({ x: 0, y: 0, add: false });
        ej.fillStyle(0x9b59b6, 1);
        ej.fillRect(0, 0, 22, 18);
        ej.lineStyle(2, 0x6c3483, 1);
        ej.strokeRect(1, 1, 20, 16);
        ej.fillStyle(0xffffff, 0.9);
        ej.fillRect(3, 4, 16, 2);
        ej.fillRect(3, 8, 16, 2);
        ej.fillStyle(0x000000, 1);
        ej.fillRect(6, 6, 2, 1);
        ej.fillRect(14, 6, 2, 1);
        ej.generateTexture('enemyJumper', 22, 18);
        ej.destroy();

        // Clever enemy (unique skin)
        const ce = this.make.graphics({ x: 0, y: 0, add: false });
        ce.fillStyle(0x1abc9c, 1);
        ce.fillRect(0, 0, 22, 18);
        ce.lineStyle(2, 0x0e6251, 1);
        ce.strokeRect(1, 1, 20, 16);
        ce.fillStyle(0x000000, 1);
        ce.fillRect(5, 6, 4, 3);
        ce.fillRect(13, 6, 4, 3);
        ce.fillStyle(0xffffff, 1);
        ce.fillRect(6, 7, 2, 1);
        ce.fillRect(14, 7, 2, 1);
        ce.generateTexture('enemyClever', 22, 18);
        ce.destroy();

        // Powerful enemy (unique skin)
        const pe = this.make.graphics({ x: 0, y: 0, add: false });
        pe.fillStyle(0x2f2f2f, 1);
        pe.fillRect(0, 0, 26, 20);
        pe.lineStyle(2, 0xffd700, 1);
        pe.strokeRect(1, 1, 24, 18);
        pe.fillStyle(0xffd700, 1);
        pe.fillTriangle(4, 2, 7, 2, 5.5, 6);
        pe.fillTriangle(12, 2, 15, 2, 13.5, 6);
        pe.fillTriangle(20, 2, 23, 2, 21.5, 6);
        pe.fillStyle(0xff3b3b, 1);
        pe.fillRect(7, 9, 4, 3);
        pe.fillRect(15, 9, 4, 3);
        pe.generateTexture('enemyPower', 26, 20);
        pe.destroy();

        // Fireball
        const fb = this.make.graphics({ x: 0, y: 0, add: false });
        fb.fillStyle(0xff6b00, 1);
        fb.fillCircle(8, 8, 8);
        fb.fillStyle(0xffd166, 1);
        fb.fillCircle(6, 6, 3);
        fb.generateTexture('fireball', 16, 16);
        fb.destroy();

        // Surprise blocks
        const sb = this.make.graphics({ x: 0, y: 0, add: false });
        sb.fillStyle(0xffc107, 1);
        sb.fillRect(0, 0, 24, 24);
        sb.lineStyle(2, 0x8d6e63, 1);
        sb.strokeRect(1, 1, 22, 22);
        sb.fillStyle(0x5d4037, 1);
        sb.fillRect(10, 6, 4, 4);
        sb.fillRect(10, 12, 4, 4);
        sb.fillRect(10, 18, 4, 2);
        sb.generateTexture('surpriseBlock', 24, 24);
        sb.clear();
        sb.fillStyle(0xb0bec5, 1);
        sb.fillRect(0, 0, 24, 24);
        sb.lineStyle(2, 0x546e7a, 1);
        sb.strokeRect(1, 1, 22, 22);
        sb.generateTexture('surpriseBlockUsed', 24, 24);
        sb.destroy();

        // Reward icons
        const ri = this.make.graphics({ x: 0, y: 0, add: false });
        ri.fillStyle(0x9c27b0, 1);
        ri.fillCircle(10, 10, 10);
        ri.fillStyle(0xffffff, 1);
        ri.fillTriangle(10, 2, 6, 12, 14, 12);
        ri.fillTriangle(10, 8, 6, 18, 14, 18);
        ri.generateTexture('rewardDoubleJump', 20, 20);
        ri.clear();
        ri.fillStyle(0x2196f3, 1);
        ri.fillCircle(10, 10, 10);
        ri.fillStyle(0xffffff, 1);
        ri.fillTriangle(6, 14, 6, 6, 16, 10);
        ri.generateTexture('rewardSpeed', 20, 20);
        ri.clear();
        ri.fillStyle(0x4caf50, 1);
        ri.fillCircle(10, 10, 10);
        ri.lineStyle(3, 0xffffff, 1);
        ri.strokeCircle(10, 10, 7);
        ri.generateTexture('rewardShield', 20, 20);
        ri.clear();
        ri.fillStyle(0xff5722, 1);
        ri.fillCircle(10, 10, 10);
        ri.fillStyle(0xffeb3b, 1);
        ri.fillCircle(12, 8, 4);
        ri.generateTexture('rewardAttack', 20, 20);
        ri.clear();
        ri.fillStyle(0xffd700, 1);
        ri.fillCircle(10, 10, 10);
        ri.fillStyle(0x000000, 1);
        ri.fillRect(6, 9, 8, 2);
        ri.generateTexture('rewardPoints', 20, 20);
        ri.destroy();

        // Power-up (mushroom-like)
        const pg = this.make.graphics({ x: 0, y: 0, add: false });
        pg.fillStyle(0xffffff, 1);
        pg.fillRect(2, 10, 20, 18);
        pg.fillStyle(0xff0000, 1);
        pg.fillCircle(12, 10, 10);
        pg.fillStyle(0xffffff, 1);
        pg.fillCircle(8, 8, 3);
        pg.fillCircle(15, 11, 3);
        pg.generateTexture('powerup', 24, 28);
        pg.destroy();

        // Cloud
        const cl = this.make.graphics({ x: 0, y: 0, add: false });
        cl.fillStyle(0xffffff, 1);
        cl.fillCircle(18, 14, 10);
        cl.fillCircle(30, 12, 12);
        cl.fillCircle(42, 14, 10);
        cl.fillRect(18, 14, 24, 12);
        cl.generateTexture('cloud', 60, 32);
        cl.destroy();

        const gp = this.make.graphics({ x: 0, y: 0, add: false });
        gp.fillStyle(0xffffff, 1);
        gp.fillRect(10, 0, 4, 96);
        gp.fillStyle(0xff0000, 1);
        gp.fillTriangle(14, 4, 38, 14, 14, 24);
        gp.fillStyle(0x8d6e63, 1);
        gp.fillRect(6, 96, 12, 8);
        gp.generateTexture('goal', 48, 104);
        gp.destroy();

        const sl = this.make.graphics({ x: 0, y: 0, add: false });
        sl.fillStyle(0xffffff, 1);
        sl.fillTriangle(0, 0, 24, 6, 0, 12);
        sl.generateTexture('slash', 24, 12);
        sl.destroy();
    }

    createBackground() {
        // Sky is handled via game backgroundColor.
        // Mountains
        this.mountains = this.add.graphics();
        this.mountains.setScrollFactor(0.25);
        this.mountains.fillStyle(0x2c3e50, 0.35);
        this.mountains.fillTriangle(200, 520, 380, 280, 560, 520);
        this.mountains.fillTriangle(520, 520, 720, 260, 920, 520);
        this.mountains.fillStyle(0x34495e, 0.35);
        this.mountains.fillTriangle(820, 520, 1020, 300, 1220, 520);

        // Moving clouds
        this.clouds = [];
        const cloudData = [
            { x: 140, y: 90, s: 1.1, v: 10 },
            { x: 420, y: 70, s: 0.9, v: 14 },
            { x: 720, y: 110, s: 1.3, v: 9 },
            { x: 980, y: 60, s: 0.8, v: 16 }
        ];
        cloudData.forEach(c => {
            const img = this.add.image(c.x, c.y, 'cloud');
            img.setScrollFactor(0.15);
            img.setScale(c.s);
            img.alpha = 0.9;
            img.v = c.v;
            this.clouds.push(img);
        });
    }

    updateBackground(delta) {
        if (!this.clouds) return;
        this.clouds.forEach(cl => {
            cl.x += (cl.v * delta) / 1000;
            if (cl.x > 1200) cl.x = -200;
        });
    }

    makeRectTexture(key, w, h, fillColor, strokeColor) {
        const gg = this.make.graphics({ x: 0, y: 0, add: false });
        gg.fillStyle(fillColor, 1);
        gg.fillRect(0, 0, w, h);
        if (strokeColor !== 0) {
            gg.lineStyle(2, strokeColor, 1);
            gg.strokeRect(1, 1, w - 2, h - 2);
        }
        gg.generateTexture(key, w, h);
        gg.destroy();
    }

    createLevel1() {
        this.groundY = 560;

        // Ground with increasing difficulty gaps
        // Easy early (small gaps), harder later (bigger gaps)
        const gaps = [
            { from: 760, to: 824 },
            { from: 1320, to: 1408 },
            { from: 2100, to: 2192 },
            { from: 3100, to: 3200 },
            { from: 4160, to: 4256 }
        ];

        const isInGap = (x) => gaps.some(g => x >= g.from && x <= g.to);

        for (let x = 0; x < this.worldWidth; x += 64) {
            if (isInGap(x)) continue;
            const tex = x < 1600 ? 'platformGreen' : (x < 3400 ? 'platform' : 'platformBlue');
            const ground = this.platforms.create(x + 32, this.groundY, tex);
            ground.refreshBody();
        }

        // Static platforms (difficulty gradually increases)
        const plats = [
            // Easy section
            { x: 380, y: 470, w: 2 },
            { x: 560, y: 420, w: 2 },
            { x: 980, y: 460, w: 3 },

            // Medium section
            { x: 1500, y: 420, w: 2 },
            { x: 1680, y: 380, w: 2 },
            { x: 1920, y: 440, w: 2 },

            // Harder section (after bigger gaps)
            { x: 2520, y: 420, w: 2 },
            { x: 2760, y: 390, w: 2 },
            { x: 2940, y: 360, w: 2 },

            // Late section
            { x: 3600, y: 440, w: 2 },
            { x: 3780, y: 400, w: 2 },
            { x: 4680, y: 380, w: 3 },
            { x: 4980, y: 360, w: 2 }
        ];

        plats.forEach(p => {
            for (let i = 0; i < p.w; i++) {
                const tex = p.x < 1600 ? 'platformGreen' : (p.x < 3400 ? 'platform' : 'platformBlue');
                const plat = this.platforms.create(p.x + i * 64, p.y, tex);
                plat.refreshBody();
            }
        });

        // Moving platforms (timing challenges)
        this.createMovingPlatform(1160, 400, 2, 'horizontal', 80, 220);
        this.createMovingPlatform(2320, 420, 2, 'horizontal', 95, 320);
        this.createMovingPlatform(3420, 380, 2, 'vertical', 70, 120);
        this.createMovingPlatform(4520, 420, 3, 'horizontal', 100, 220);

        // Bonus route (reachable with skillful jumps, but not required)
        // A small staircase up to a higher ledge.
        this.platforms.create(3120, 460, 'platformBlue').refreshBody();
        this.platforms.create(3200, 420, 'platformBlue').refreshBody();
        this.platforms.create(3280, 380, 'platformBlue').refreshBody();
        for (let i = 0; i < 4; i++) {
            this.platforms.create(3360 + i * 64, 340, 'platformBlue').refreshBody();
        }
    }

    onCollectBonusCoin(player, coin) {
        coin.destroy();
        this.coins += 1;
        this.score += 25;
        this.playTingTing();
        this.updateUI();

        if (this.coins === 100) {
            this.showCenterMessage('You are a legend 🔥', 2500);
        }
    }

    onCollectPowerUp(player, powerup) {
        powerup.destroy();
        this.isPoweredUp = true;
        this.powerUpTimerMs = 10_000;
        this.player.setTint(0xfff176);
        this.canFire = true;
        this.fireCooldownMs = 0;
        this.attackBoostTimerMs = this.powerUpTimerMs;
        this.showCenterMessage('POWER UP! (Fireball: F)', 1400);
        this.updateUI();
    }

    createMovingPlatform(x, y, tiles, mode, speed, range) {
        // Moving platforms are dynamic, immovable bodies.
        // We build them as multiple tiles that move together as one physics body.
        const platform = this.movingPlatforms.create(x, y, 'platform');
        platform.setDisplaySize(tiles * 64, 16);
        platform.body.setSize(tiles * 64, 16, true);
        platform.refreshBody();

        platform.startX = x;
        platform.startY = y;
        platform.mode = mode;
        platform.speed = speed;
        platform.range = range;
        platform.dir = 1;

        platform._lastX = platform.x;
        platform._lastY = platform.y;
        platform._dx = 0;
        platform._dy = 0;

        return platform;
    }

    updateMovingPlatforms(delta) {
        this.movingPlatforms.children.iterate(p => {
            if (!p || !p.body) return;

            p._lastX = p.x;
            p._lastY = p.y;

            if (p.mode === 'horizontal') {
                p.x += (p.speed * p.dir) * (delta / 1000);
                if (Math.abs(p.x - p.startX) > p.range) p.dir *= -1;
            } else {
                p.y += (p.speed * p.dir) * (delta / 1000);
                if (Math.abs(p.y - p.startY) > p.range) p.dir *= -1;
            }

            p._dx = p.x - p._lastX;
            p._dy = p.y - p._lastY;

            p.body.updateFromGameObject();
        });
    }

    onRideMovingPlatform(player, platform) {
        // Carry the player with the platform only when standing on it.
        if (!player.body || !platform.body) return;
        if (player.body.touching.down && platform.body.touching.up) {
            player.x += platform._dx || 0;
            player.y += platform._dy || 0;
        }
    }

    spawnCoins() {
        // Main path coins (easy early, harder later)
        const positions = [];

        for (let x = 200; x < this.worldWidth - 200; x += 70) {
            let y = this.groundY - 60;
            if (x > 1400 && x < 2200) y = this.groundY - 120;
            if (x > 2600 && x < 3400) y = this.groundY - 160;
            if (x > 4200) y = this.groundY - 120;
            positions.push({ x, y });
        }

        // Clamp count so it stays reasonable but reaches 100.
        const maxCoins = 110;
        for (let i = 0; i < Math.min(maxCoins, positions.length); i++) {
            this.coinsGroup.create(positions[i].x, positions[i].y, 'coin').refreshBody();
        }
    }

    spawnBonusCoins() {
        // Hidden-ish bonus route coins
        const baseX = 3220;
        for (let i = 0; i < 25; i++) {
            this.bonusCoinsGroup.create(baseX + i * 36, 300, 'coin').refreshBody();
        }

        // A few risky high coins late game
        const risky = [
            { x: 3880, y: 360 },
            { x: 3920, y: 330 },
            { x: 3960, y: 300 },
            { x: 4840, y: 330 },
            { x: 4880, y: 300 }
        ];
        risky.forEach(p => this.bonusCoinsGroup.create(p.x, p.y, 'coin').refreshBody());
    }

    spawnPowerUp() {
        // Put it on a medium challenge platform
        this.powerUpsGroup.create(1700, 340, 'powerup').refreshBody();
    }

    spawnSurpriseBlocks() {
        const blocks = [
            { x: 600, y: 360, reward: 'points' },
            { x: 1180, y: 320, reward: 'doubleJump' },
            { x: 2040, y: 360, reward: 'speed' },
            { x: 3200, y: 340, reward: 'shield' },
            { x: 4680, y: 300, reward: 'attack' }
        ];

        blocks.forEach(b => {
            const block = this.surpriseBlocks.create(b.x, b.y, 'surpriseBlock');
            block.setData('used', false);
            block.setData('reward', b.reward);
            block.refreshBody();
        });
    }

    spawnEnemies() {
        const segments = [];
        const statics = this.platforms.getChildren().filter(p => p.body && Math.abs(p.y - this.groundY) > 2);
        statics.sort((a, b) => (a.y === b.y) ? (a.x - b.x) : (a.y - b.y));
        let curr = null;
        for (let i = 0; i < statics.length; i++) {
            const s = statics[i];
            if (!curr || s.y !== curr.y || Math.round(s.x - curr.maxX) !== 64) {
                if (curr) segments.push(curr);
                curr = { y: s.y, minX: s.x, maxX: s.x };
            } else {
                curr.maxX = s.x;
            }
        }
        if (curr) segments.push(curr);

        this.movingPlatforms.getChildren().forEach(mp => {
            const half = (mp.displayWidth || (mp.body && mp.body.width) || 64) / 2;
            segments.push({ y: mp.y, minX: mp.x - half, maxX: mp.x + half });
        });

        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            const cx = (seg.minX + seg.maxX) * 0.5;
            const cy = seg.y - 28;
            let type = 'walker';
            if (cx >= 1200 && cx < 2200) type = 'fast';
            else if (cx >= 2200 && cx < 3200) type = 'jumper';
            else if (cx >= 3200 && cx < 4200) type = 'clever';
            else if (cx >= 4200) type = 'powerful';
            this.createEnemy(cx, cy, type);
        }
    }

    createEnemy(x, y, type) {
        let key = 'enemy';
        if (type === 'fast') key = 'enemyFast';
        if (type === 'jumper') key = 'enemyJumper';
        if (type === 'clever') key = 'enemyClever';
        if (type === 'powerful') key = 'enemyPower';

        const e = this.enemiesGroup.create(x, y, key);
        e.type = type;
        e.setCollideWorldBounds(true);
        e.setBounce(0);
        if (type === 'powerful') {
            e.body.setSize(22, 18, true);
        } else {
            e.body.setSize(18, 16, true);
        }
        e.body.setMaxVelocity(300, 900);

        e.aiCooldownMs = 0;

        if (type === 'walker') {
            e.setVelocityX(70);
        } else if (type === 'fast') {
            e.setVelocityX(140);
            e.turnTimer = 0;
        } else if (type === 'jumper') {
            e.setVelocityX(80);
            e.jumpTimer = 0;
        } else if (type === 'clever') {
            e.setVelocityX(100);
            e.turnTimer = 0;
        } else if (type === 'powerful') {
            e.setVelocityX(90);
            e.chaseTimer = 0;
            e.jumpTimer = 0;
        }

        return e;
    }

    platformAtPoint(x, y) {
        // Check static platforms
        const statics = this.platforms.getChildren();
        for (let i = 0; i < statics.length; i++) {
            const b = statics[i].body;
            if (!b) continue;
            const left = (b.left !== undefined) ? b.left : b.x;
            const right = (b.right !== undefined) ? b.right : (b.x + b.width);
            const top = (b.top !== undefined) ? b.top : b.y;
            const bottom = (b.bottom !== undefined) ? b.bottom : (b.y + b.height);
            if (x >= left && x <= right && y >= top && y <= bottom) return true;
        }

        // Check moving platforms
        const movers = this.movingPlatforms.getChildren();
        for (let i = 0; i < movers.length; i++) {
            const b = movers[i].body;
            if (!b) continue;
            const left = (b.left !== undefined) ? b.left : b.x;
            const right = (b.right !== undefined) ? b.right : (b.x + b.width);
            const top = (b.top !== undefined) ? b.top : b.y;
            const bottom = (b.bottom !== undefined) ? b.bottom : (b.y + b.height);
            if (x >= left && x <= right && y >= top && y <= bottom) return true;
        }

        return false;
    }

    hasGroundAhead(enemy, dir) {
        if (!enemy.body) return true;
        const probeX = enemy.body.center.x + dir * (enemy.body.width * 0.5 + 8);
        const probeY = enemy.body.bottom + 6;
        return this.platformAtPoint(probeX, probeY);
    }

    updateEnemies(delta) {
        this.enemiesGroup.children.iterate(e => {
            if (!e || !e.active || !e.body) return;

            // Enemy dies if it falls into a pit
            if (e.y > this.worldHeight + 80) {
                e.disableBody(true, true);
                return;
            }

            if (e.type === 'walker') {
                if (e.body.blocked.left) e.setVelocityX(70);
                if (e.body.blocked.right) e.setVelocityX(-70);
            } else if (e.type === 'fast') {
                e.turnTimer = (e.turnTimer || 0) + delta;
                if (e.body.blocked.left) e.setVelocityX(140);
                if (e.body.blocked.right) e.setVelocityX(-140);
                if (e.turnTimer > 900) {
                    e.turnTimer = 0;
                    e.setVelocityX(-e.body.velocity.x);
                }
            } else if (e.type === 'jumper') {
                if (e.body.blocked.left) e.setVelocityX(90);
                if (e.body.blocked.right) e.setVelocityX(-90);
                e.jumpTimer = (e.jumpTimer || 0) + delta;
                if (e.jumpTimer > 1100 && e.body.blocked.down) {
                    e.jumpTimer = 0;
                    e.setVelocityY(-420);
                }
            } else if (e.type === 'clever') {
                // Clever enemy avoids gaps (doesn't walk into pits)
                const dir = (e.body.velocity.x >= 0) ? 1 : -1;
                if (!this.hasGroundAhead(e, dir)) {
                    e.setVelocityX(-e.body.velocity.x || -100);
                }
                if (e.body.blocked.left) e.setVelocityX(110);
                if (e.body.blocked.right) e.setVelocityX(-110);

                // Small hesitation/feint behavior
                e.turnTimer = (e.turnTimer || 0) + delta;
                if (e.turnTimer > 1300) {
                    e.turnTimer = 0;
                    e.setVelocityX((Math.random() < 0.5 ? -1 : 1) * 110);
                }
            } else if (e.type === 'powerful') {
                // Powerful enemy: smarter chase + gap avoidance + occasional jumps
                const toPlayer = this.player.x - e.x;
                const dist = Math.abs(toPlayer);
                const desiredDir = toPlayer >= 0 ? 1 : -1;

                // Avoid pits even while chasing
                if (!this.hasGroundAhead(e, desiredDir)) {
                    e.setVelocityX(-desiredDir * 140);
                } else if (dist < 520) {
                    e.setVelocityX(desiredDir * 170);
                } else {
                    // Patrol when player far away
                    if (e.body.blocked.left) e.setVelocityX(110);
                    if (e.body.blocked.right) e.setVelocityX(-110);
                }

                e.jumpTimer = (e.jumpTimer || 0) + delta;
                if (e.jumpTimer > 1500 && e.body.blocked.down && dist < 420 && this.player.y < e.y - 40) {
                    e.jumpTimer = 0;
                    e.setVelocityY(-460);
                }
            }

            if (e.body.velocity.x < 0) e.setFlipX(true);
            if (e.body.velocity.x > 0) e.setFlipX(false);
        });
    }

    ensureAudio() {
        if (this.audioCtx) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.audioCtx = new Ctx();
    }

    playTingTing() {
        // Funny “ting ting” using WebAudio (no external files).
        this.ensureAudio();
        if (!this.audioCtx) return;

        const now = this.audioCtx.currentTime;
        const playTone = (t, freq) => {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start(t);
            osc.stop(t + 0.14);
        };

        playTone(now, 1200);
        playTone(now + 0.13, 1600);
    }

    playJumpSound() {
        this.ensureAudio();
        if (!this.audioCtx) return;

        const t = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(380, t);
        osc.frequency.exponentialRampToValueAtTime(780, t + 0.08);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
    }

    playStompSound() {
        this.ensureAudio();
        if (!this.audioCtx) return;

        const t = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.12);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
    }

    startMusic() {
        if (this.musicStarted) return;
        this.ensureAudio();
        if (!this.audioCtx) return;

        this.musicStarted = true;
        const bpm = 120;
        const beatMs = (60_000 / bpm);
        const notes = [
            392.0, 493.9, 523.3, 587.3,
            659.3, 587.3, 523.3, 493.9
        ];

        let idx = 0;
        this.musicTimerId = window.setInterval(() => {
            if (!this.audioCtx || this.isGameOver) return;
            const t = this.audioCtx.currentTime;
            const freq = notes[idx % notes.length];
            idx++;

            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.06, t + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start(t);
            osc.stop(t + 0.18);
        }, beatMs);
    }

    onCollectCoin(player, coin) {
        coin.destroy();
        this.coins += 1;
        this.score += 10;
        this.playTingTing();
        this.updateUI();

        if (this.coins === 100) {
            this.showCenterMessage('You are a legend 🔥', 2500);
        }
    }

    onHitEnemy(player, enemy) {
        if (!enemy.active) return;

        const playerBottom = (player.body.bottom !== undefined) ? player.body.bottom : (player.body.y + player.body.height);
        const enemyTop = (enemy.body.top !== undefined) ? enemy.body.top : enemy.body.y;
        const isFalling = player.body.velocity.y > 30;
        const isAbove = playerBottom <= enemyTop + 10;
        const contactTop = player.body.touching.down && enemy.body.touching.up;

        if ((isFalling && isAbove) || contactTop) {
            enemy.disableBody(true, true);
            this.score += 50;
            this.playStompSound();
            this.updateUI();
            player.setVelocityY(-260);
            this.wobbleJump();
            return;
        }

        // Side/front/bottom touch kills player (unless shield is active)
        if (this.shieldActive) {
            this.shieldActive = false;
            this.shieldTimerMs = 0;
            this.tweens.add({
                targets: this.player,
                alpha: 0.2,
                duration: 80,
                yoyo: true,
                repeat: 3,
                onComplete: () => {
                    this.player.alpha = 1;
                }
            });
            this.playDamageSound();
            this.updatePlayerTint();
            this.updateUI();
            return;
        }

        this.triggerGameOver();
    }

    updateUI() {
        this.uiScore.setText(`Score: ${this.score}`);
        this.uiCoins.setText(`Coins: ${this.coins}`);
        this.uiLives.setText(`Lives: ${this.lives}`);
        this.uiPower.setText(this.canFire ? 'Fireball: ON (press F)' : '');

        const buffs = [];
        if (this.doubleJumpActive) buffs.push('Double Jump');
        if (this.speedBoostActive) buffs.push('Speed Boost');
        if (this.shieldActive) buffs.push('Shield');
        this.uiBuffs.setText(buffs.length ? `Buffs: ${buffs.join(' | ')}` : '');
    }

    updatePlayerTint() {
        // Priority: shield > speed > double jump > powered up > none
        if (this.shieldActive) {
            this.player.setTint(0x80d8ff);
            return;
        }
        if (this.speedBoostActive) {
            this.player.setTint(0x90caf9);
            return;
        }
        if (this.doubleJumpActive) {
            this.player.setTint(0xce93d8);
            return;
        }
        if (this.isPoweredUp) {
            this.player.setTint(0xfff176);
            return;
        }
        this.player.clearTint();
    }

    playPowerUpSound() {
        this.ensureAudio();
        if (!this.audioCtx) return;

        const t = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(1040, t + 0.12);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
    }

    playAttackSound() {
        this.ensureAudio();
        if (!this.audioCtx) return;

        const t = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(920, t + 0.06);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
    }

    playDamageSound() {
        this.ensureAudio();
        if (!this.audioCtx) return;

        const t = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.2);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
    }

    popRewardIcon(block, textureKey) {
        const icon = this.add.image(block.x, block.y - 18, textureKey);
        icon.setScale(1.0);
        this.tweens.add({
            targets: icon,
            y: icon.y - 28,
            alpha: 0,
            duration: 800,
            ease: 'Sine.easeOut',
            onComplete: () => icon.destroy()
        });

        this.tweens.add({
            targets: block,
            y: block.y - 6,
            duration: 80,
            yoyo: true
        });
    }

    onHitSurpriseBlock(player, block) {
        if (!block || block.getData('used')) return;
        if (!player.body || !block.body) return;

        const hitFromBelow = player.body.touching.up && block.body.touching.down;
        if (!hitFromBelow) return;

        block.setData('used', true);
        block.setTexture('surpriseBlockUsed');
        block.refreshBody();

        const reward = block.getData('reward');
        this.applySurpriseReward(reward, block);
    }

    applySurpriseReward(reward, block) {
        this.playPowerUpSound();

        if (reward === 'doubleJump') {
            this.doubleJumpActive = true;
            this.doubleJumpTimerMs = 12_000;
            this.popRewardIcon(block, 'rewardDoubleJump');
            this.showCenterMessage('Double Jump!', 900);
        } else if (reward === 'speed') {
            this.speedBoostActive = true;
            this.speedBoostTimerMs = 10_000;
            this.popRewardIcon(block, 'rewardSpeed');
            this.showCenterMessage('Speed Boost!', 900);
        } else if (reward === 'shield') {
            this.shieldActive = true;
            this.shieldTimerMs = 10_000;
            this.popRewardIcon(block, 'rewardShield');
            this.showCenterMessage('Shield!', 900);
        } else if (reward === 'attack') {
            this.canFire = true;
            this.attackBoostTimerMs = 10_000;
            this.popRewardIcon(block, 'rewardAttack');
            this.showCenterMessage('Attack Power! (F)', 900);
        } else {
            this.score += 250;
            this.popRewardIcon(block, 'rewardPoints');
            this.showCenterMessage('+250!', 800);
        }

        this.updatePlayerTint();
        this.updateUI();
    }

    spawnFireball() {
        if (!this.canFire) return;
        if (this.fireCooldownMs > 0) return;

        const dir = this.player.flipX ? -1 : 1;
        const startX = this.player.x + dir * 16;
        const startY = this.player.y - 6;

        const fireball = this.fireballs.get(startX, startY, 'fireball');
        if (!fireball) return;

        fireball.setActive(true);
        fireball.setVisible(true);

        fireball.body.allowGravity = true;
        fireball.setCircle(7);
        fireball.setBounce(0.6, 0.65);
        fireball.setVelocity(dir * 420, -140);
        fireball.lifespanMs = 2400;

        this.fireCooldownMs = 260;
        this.playAttackSound();
    }

    spawnMeleeHit() {
        if (this.attackBoostTimerMs <= 0) return;
        if (this.meleeCooldownMs > 0) return;
        const dir = this.player.flipX ? -1 : 1;
        const startX = this.player.x + dir * 22;
        const startY = this.player.y - 6;
        const hit = this.meleeHits.get(startX, startY, 'slash');
        if (!hit) return;
        hit.setActive(true);
        hit.setVisible(true);
        hit.body.allowGravity = false;
        hit.setAngle(dir > 0 ? 0 : 180);
        hit.lifespanMs = 140;
        hit.body.setCircle ? hit.body.setCircle(10) : hit.body.setSize(22, 12, true);
        this.playAttackSound();
        this.meleeCooldownMs = 280;
    }

    onFireballHitPlatform(fireball) {
        if (!fireball || !fireball.body) return;
        fireball.disableBody(true, true);
    }

    onFireballHitEnemy(fireball, enemy) {
        if (!fireball || !enemy) return;
        if (!enemy.active) return;

        fireball.disableBody(true, true);
        enemy.disableBody(true, true);
        this.score += 50;
        this.playStompSound();
        this.updateUI();
    }

    onMeleeHitEnemy(hit, enemy) {
        if (!hit || !enemy) return;
        if (!enemy.active) return;
        hit.disableBody(true, true);
        enemy.disableBody(true, true);
        this.score += 50;
        this.playAttackSound();
        this.updateUI();
    }

    showCenterMessage(text, durationMs) {
        const x = this.cameras.main.midPoint.x;
        const y = this.cameras.main.midPoint.y;
        const t = this.add.text(x, y, text, {
            fontSize: '44px',
            color: '#ffd700',
            backgroundColor: '#000000',
            padding: { x: 16, y: 12 }
        }).setOrigin(0.5);

        this.time.delayedCall(durationMs, () => t.destroy());
    }

    onReachGoal(player, goal) {
        if (this.goalReached || this.isGameOver) return;
        this.goalReached = true;
        this.levelComplete = true;
        this.physics.pause();
        if (this.musicTimerId !== null) {
            window.clearInterval(this.musicTimerId);
            this.musicTimerId = null;
        }
        const x = this.cameras.main.midPoint.x;
        const y = this.cameras.main.midPoint.y;
        this.add.text(x, y, 'Level Complete!', {
            fontSize: '40px',
            color: '#00ff00',
            backgroundColor: '#000000',
            padding: { x: 16, y: 12 }
        }).setOrigin(0.5);
        this.startDance();
    }

    triggerGameOver() {
        if (this.isGameOver) return;
        this.isGameOver = true;
        this.playDamageSound();
        this.physics.pause();

        if (this.musicTimerId !== null) {
            window.clearInterval(this.musicTimerId);
            this.musicTimerId = null;
        }

        const x = this.cameras.main.midPoint.x;
        const y = this.cameras.main.midPoint.y;
        this.add.text(x, y, 'Mario is on a pizza break 🍕', {
            fontSize: '40px',
            color: '#ff0000',
            backgroundColor: '#ffffff',
            padding: { x: 16, y: 12 }
        }).setOrigin(0.5);
    }

    startDance() {
        if (this.isDancing) return;
        this.isDancing = true;

        this.tweens.add({
            targets: this.player,
            angle: { from: -10, to: 10 },
            duration: 120,
            yoyo: true,
            repeat: 8,
            onComplete: () => {
                this.player.setAngle(0);
                this.isDancing = false;
            }
        });
    }

    wobbleJump() {
        this.tweens.add({
            targets: this.player,
            scaleX: 1.06,
            scaleY: 0.94,
            duration: 90,
            yoyo: true,
            repeat: 1
        });
    }

    update(time, delta) {
        if (this.isGameOver || this.levelComplete) return;

        this.updateBackground(delta);
        this.updateMovingPlatforms(delta);
        this.updateEnemies(delta);

        // Power-up timer
        if (this.isPoweredUp) {
            this.powerUpTimerMs -= delta;
            if (this.powerUpTimerMs <= 0) {
                this.isPoweredUp = false;
                this.powerUpTimerMs = 0;
                this.updatePlayerTint();
                if (this.attackBoostTimerMs <= 0) {
                    this.canFire = false;
                }
                this.fireCooldownMs = 0;
                this.updateUI();
            }
        }

        if (this.attackBoostTimerMs > 0) {
            this.attackBoostTimerMs -= delta;
            if (this.attackBoostTimerMs <= 0) {
                this.attackBoostTimerMs = 0;
                if (!this.isPoweredUp) {
                    this.canFire = false;
                    this.updateUI();
                }
            }
        }

        if (this.doubleJumpActive) {
            this.doubleJumpTimerMs -= delta;
            if (this.doubleJumpTimerMs <= 0) {
                this.doubleJumpActive = false;
                this.doubleJumpTimerMs = 0;
                this.extraJumpAvailable = false;
                this.updatePlayerTint();
                this.updateUI();
            }
        }

        if (this.speedBoostActive) {
            this.speedBoostTimerMs -= delta;
            if (this.speedBoostTimerMs <= 0) {
                this.speedBoostActive = false;
                this.speedBoostTimerMs = 0;
                this.updatePlayerTint();
                this.updateUI();
            }
        }

        if (this.shieldActive) {
            this.shieldTimerMs -= delta;
            if (this.shieldTimerMs <= 0) {
                this.shieldActive = false;
                this.shieldTimerMs = 0;
                this.updatePlayerTint();
                this.updateUI();
            }
        }

        if (this.fireCooldownMs > 0) {
            this.fireCooldownMs = Math.max(0, this.fireCooldownMs - delta);
        }
        if (this.meleeCooldownMs > 0) {
            this.meleeCooldownMs = Math.max(0, this.meleeCooldownMs - delta);
        }

        if (Phaser.Input.Keyboard.JustDown(this.fireKey)) {
            this.spawnFireball();
        }
        if (Phaser.Input.Keyboard.JustDown(this.specialKey)) {
            this.spawnMeleeHit();
        }

        // Cleanup fireballs
        this.fireballs.children.iterate(f => {
            if (!f || !f.active) return;
            f.lifespanMs = (f.lifespanMs || 0) - delta;
            if (f.lifespanMs <= 0 || f.y > this.worldHeight + 120 || f.x < -100 || f.x > this.worldWidth + 100) {
                f.disableBody(true, true);
            }
        });
        this.meleeHits.children.iterate(h => {
            if (!h || !h.active) return;
            h.lifespanMs = (h.lifespanMs || 0) - delta;
            if (h.lifespanMs <= 0) {
                h.disableBody(true, true);
            }
        });

        const left = this.cursors.left.isDown;
        const right = this.cursors.right.isDown;
        const jumpDown = this.jumpKey.isDown || this.cursors.up.isDown;

        // Coyote time
        if (this.player.body.blocked.down) {
            this.coyoteTimer = this.coyoteMs;
            if (this.doubleJumpActive) {
                this.extraJumpAvailable = true;
            }
        } else {
            this.coyoteTimer = Math.max(0, this.coyoteTimer - delta);
        }

        // Jump buffer
        if (Phaser.Input.Keyboard.JustDown(this.jumpKey) || Phaser.Input.Keyboard.JustDown(this.cursors.up)) {
            this.jumpBufferTimer = this.jumpBufferMs;
        } else {
            this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - delta);
        }

        // Horizontal movement (Mario-like)
        const accel = this.isPoweredUp ? 1500 : 1100;
        const baseSpeed = this.isPoweredUp ? 290 : this.baseMaxSpeed;
        const maxSpeed = this.speedBoostActive ? Math.round(baseSpeed * 1.25) : baseSpeed;
        if (left) {
            this.player.setAccelerationX(-accel);
            this.player.setFlipX(true);
        } else if (right) {
            this.player.setAccelerationX(accel);
            this.player.setFlipX(false);
        } else {
            this.player.setAccelerationX(0);
        }
        this.player.setMaxVelocity(maxSpeed, this.maxFallSpeed);

        // Idle -> dance (3s)
        const movingHoriz = Math.abs(this.player.body.velocity.x) > 5;
        const movingInput = left || right || jumpDown;
        const onGround = this.player.body.blocked.down;
        if (!movingHoriz && !movingInput && onGround) {
            this.idleMs += delta;
            if (this.idleMs >= 3000) {
                this.idleMs = 0;
                this.startDance();
            }
        } else {
            this.idleMs = 0;
        }

        // Start jump when buffer is active and coyote is active
        const canJump = this.coyoteTimer > 0;
        if (this.jumpBufferTimer > 0 && canJump) {
            const jumpVel = this.isPoweredUp ? 420 : this.baseJumpVelocity;
            this.player.setVelocityY(-jumpVel);
            this.jumpHoldMs = this.jumpMaxHoldMs;
            this.jumpBufferTimer = 0;
            this.coyoteTimer = 0;
            this.wobbleJump();
            this.playJumpSound();
        }

        // Double jump
        if (this.jumpBufferTimer > 0 && !canJump && this.doubleJumpActive && this.extraJumpAvailable) {
            const jumpVel = this.isPoweredUp ? 400 : 330;
            this.player.setVelocityY(-jumpVel);
            this.jumpHoldMs = Math.round(this.jumpMaxHoldMs * 0.6);
            this.jumpBufferTimer = 0;
            this.extraJumpAvailable = false;
            this.wobbleJump();
            this.playJumpSound();
        }

        // Variable jump: holding jump gives a little extra upward boost for a short time
        if (jumpDown && this.jumpHoldMs > 0 && this.player.body.velocity.y < 0) {
            const dt = delta / 1000;
            const boost = this.jumpBoostPerSecond * dt;
            this.player.setVelocityY(this.player.body.velocity.y - boost);
            this.jumpHoldMs = Math.max(0, this.jumpHoldMs - delta);
        }

        // Jump cut: releasing early makes a short hop
        if (!jumpDown && this.player.body.velocity.y < 0 && this.jumpHoldMs > 0) {
            this.player.setVelocityY(this.player.body.velocity.y * this.jumpCutMultiplier);
            this.jumpHoldMs = 0;
        }

        // Better falling: slightly faster fall than rise (delta-scaled + capped)
        if (this.player.body.velocity.y > 0) {
            const dt = delta / 1000;
            const newVy = this.player.body.velocity.y + (this.extraFallAccel * dt);
            this.player.setVelocityY(Math.min(newVy, this.maxFallSpeed));
        } else {
            // Even while rising, keep velocity within reasonable cap
            this.player.setVelocityY(Math.max(this.player.body.velocity.y, -this.maxFallSpeed));
        }

        // If player falls off the world
        if (this.player.y > this.worldHeight + 80) {
            this.triggerGameOver();
        }
    }
}

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 400,
    parent: 'gameContainer',
    backgroundColor: '#5C94FC',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 900 },
            debug: false
        }
    },
    scene: [MainScene],
    pixelArt: true
};

new Phaser.Game(config);
