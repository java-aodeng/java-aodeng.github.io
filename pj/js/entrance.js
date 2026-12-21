(() => {
    const intro = document.getElementById('intro');
    const main = document.getElementById('main');
    let opened = false;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const album = document.getElementById('album');
    const terminal = document.getElementById('terminal');
    const segments = Array.from(document.querySelectorAll('#segments button'));
    const duration = 6500;
    let active = 0, timer, request = 0;
    intro.style.setProperty('--duration', duration + 'ms');

    function schedule() {
        if (!reduced) timer = setTimeout(() => changePhoto(active + 1), duration);
    }

    // 交给 picture 选择横竖版，等新照片解码后再替换，快速滑动时只响应最后一次。
    async function changePhoto(index) {
        const next = (index + segments.length) % segments.length;
        if (next === active || intro.classList.contains('opening')) return;
        const version = ++request;
        clearTimeout(timer);

        const picture = document.createElement('picture');
        picture.dataset.slide = next;
        const source = document.createElement('source');
        source.media = album.querySelector('source').media;
        source.srcset = memories.coverPhoto(next, true);
        const image = new Image();
        image.alt = '';
        picture.append(source, image);
        image.src = memories.coverPhoto(next, false);
        try {
            await image.decode();
        } catch {
            if (version === request) schedule();
            return;
        }
        if (version !== request) return;
        const previous = album.lastElementChild;
        album.append(picture);
        picture.getBoundingClientRect();
        picture.classList.add('current');
        setTimeout(() => previous.remove(), reduced ? 0 : 1250);
        segments[active].removeAttribute('aria-current');
        segments[next].setAttribute('aria-current', 'true');
        active = next;
        schedule();
    }

    segments.forEach((segment, i) => {
        segment.addEventListener('click', () => changePhoto(i));
    });
    intro.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') changePhoto(active - 1);
        if (event.key === 'ArrowRight') changePhoto(active + 1);
    });

    let start, swiped = false;
    terminal.addEventListener('pointerdown', event => {
        if (!event.isPrimary) return;
        terminal.setPointerCapture(event.pointerId);
        start = memories.scenePoint(terminal, event);
        swiped = false;
    });
    terminal.addEventListener('pointerup', event => {
        if (!start || !event.isPrimary) return;
        const end = memories.scenePoint(terminal, event);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        // 部分手机滑动后的轻点只触发 pointerup，不会补发 click。
        if (event.pointerType === 'touch' && Math.hypot(dx, dy) < 10) {
            enterLetter();
            return;
        }
        if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
        swiped = true;
        changePhoto(active + (dx < 0 ? 1 : -1));
    });

    const stars = document.getElementById('stars');
    const ctx = stars.getContext('2d');
    let width, height, lights, frame, lastDraw = 0;

    function resize() {
        const ratio = Math.min(devicePixelRatio, 2);
        width = intro.clientWidth;
        height = intro.clientHeight;
        stars.width = width * ratio;
        stars.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        lights = Array.from({ length: Math.min(160, Math.ceil(width * height / 5300)) }, () => ({
            x: Math.random() * width, y: Math.random() * height,
            phase: Math.random() * 6.28, size: .5 + Math.random() ** 3 * 1.4
        }));
        if (reduced) drawStars(0);
    }

    function drawStars(now, gather = 0) {
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#fff0cd';
        for (const star of lights) {
            const t = now / 1300 + star.phase;
            const sx = star.x + 8 * Math.sin(t);
            const sy = (star.y + height - (now / 85) % height) % height;
            const x = sx + (width / 2 - sx) * gather;
            const y = sy + (height / 2 - sy) * gather;
            ctx.globalAlpha = (.48 + .38 * Math.sin(t)) * (1 - gather);
            ctx.beginPath();
            ctx.arc(x, y, star.size, 0, Math.PI * 2);
            ctx.fill();
            if (star.size > 1.7) {
                ctx.fillRect(x - .45, y - 5, .9, 10);
                ctx.fillRect(x - 4, y - .45, 8, .9);
            }
        }
    }

    function ease(value) {
        const t = Math.max(0, Math.min(1, value));
        return t * t * (3 - 2 * t);
    }

    function showLetter() {
        const start = new Date(2025, 2, 8, 19);
        const clock = document.getElementById('clock');
        function tick() {
            const seconds = Math.floor((Date.now() - start) / 1000);
            const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
                Math.floor(seconds / 60) % 60, seconds % 60];
            clock.innerHTML = values.map((n, i) =>
                '<b>' + String(n).padStart(2, '0') + '</b>' + '天时分秒'[i]).join('');
        }
        tick();
        setInterval(tick, 1000);
        document.getElementById('wrap').classList.add('ready');
        if (reduced) return memories.reveal();

        typeText(document.querySelectorAll('#code p'));
    }

    // 保留原文换行和占位，逐字显现时只移动光标，不重排页面。
    function typeText(blocks) {
        if (reduced) return;
        const letters = [];
        for (const block of blocks) {
            for (const node of Array.from(block.childNodes)) {
                if (node.nodeType !== Node.TEXT_NODE) continue;
                const fragment = document.createDocumentFragment();
                for (const char of node.data) {
                    const span = document.createElement('span');
                    span.textContent = char;
                    span.className = 'pending';
                    fragment.append(span);
                    letters.push(span);
                }
                node.replaceWith(fragment);
            }
        }
        let index = 0;
        function typeNext() {
            const letter = letters[index++];
            if (!letter.isConnected) return;
            if (index > 1) letters[index - 2].classList.remove('typing');
            letter.className = 'typing';
            if (index === letters.length) {
                setTimeout(() => letter.classList.remove('typing'), 1700);
                memories.reveal();
                return;
            }
            const next = letters[index];
            let pause = 68;
            if (letter.parentNode.classList.contains('wish')) pause = 108;
            if (letter.textContent === '，') pause += 230;
            if (next.parentNode !== letter.parentNode) pause += 480;
            else if (next.previousSibling !== letter) pause += letter.textContent === '…' ? 950 : 300;
            setTimeout(typeNext, pause);
        }
        setTimeout(typeNext, 480);
    }

    async function growTree(tree) {
        const canvas = tree.canvas;
        const seed = tree.seed;
        const foot = tree.footer;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

        // 沿用原版每 10ms 推进一步的节奏，不在一帧里补画多次。
        while (seed.canScale()) {
            seed.scale(0.95);
            if (!reduced) await wait(10);
        }
        while (seed.canMove()) {
            seed.move(0, 2);
            foot.draw();
            if (!reduced) await wait(10);
        }
        do {
            tree.grow();
            if (!reduced) await wait(10);
        } while (tree.canGrow());
        do {
            tree.flower(2);
            if (!reduced) await wait(10);
        } while (tree.canFlower());

        showLetter();
        if (reduced) return;
        canvas.style.backgroundImage = 'url(' + canvas.toDataURL() + ')';
        while (true) {
            tree.ctx.clearRect(0, 0, canvas.width, canvas.height);
            tree.jump();
            foot.draw();
            await wait(25);
        }
    }

    function draw(now) {
        if (!reduced) frame = requestAnimationFrame(draw);
        const delta = now - lastDraw;
        if (delta < 32 && lastDraw) return;
        lastDraw = now;
        drawStars(now);
    }

    // 提前生成枝干和花朵，但只在拆信后开始绘制。提前点击也复用同一棵树。
    const canvas = document.getElementById('canvas');
    let tree;
    function prepareLetter() {
        if (tree) return;
        tree = createTree(canvas);
        memories.warmAlbum();
    }

    // 星光聚拢后，让树的种子从画面中央出现，移动到原版动画起点后再开始下落。
    function enterLetter() {
        if (intro.hidden || intro.classList.contains('opening')) return;
        clearTimeout(typingTimer);
        clearTimeout(timer);
        request++;
        cancelAnimationFrame(frame);
        removeEventListener('resize', resize);
        main.hidden = false;
        if (opened) {
            intro.hidden = true;
            return;
        }
        opened = true;
        prepareLetter();
        const finish = () => {
            intro.hidden = true;
            intro.classList.remove('opening');
            intro.style.opacity = '';
            tree.ctx.clearRect(0, 0, canvas.width, canvas.height);
            growTree(tree);
        };
        if (reduced) return finish();

        intro.classList.add('opening');
        const clicked = performance.now();
        const point = tree.seed.heart.point;
        function transition(now) {
            const t = Math.min(1, (now - clicked) / 1450);
            const from = intro.getBoundingClientRect();
            const center = memories.scenePoint(canvas, {
                clientX: from.left + from.width / 2,
                clientY: from.top + from.height / 2
            });
            const x = center.x * canvas.width / center.width;
            const y = center.y * canvas.height / center.height;
            const distance = 1 - ease((t - .14) / .86);
            drawStars(now, ease(t * 1.8));
            intro.style.opacity = 1 - ease((t - .15) / .82);

            const pen = tree.ctx;
            pen.clearRect(0, 0, canvas.width, canvas.height);
            pen.save();
            pen.globalAlpha = ease(t * 3);
            pen.translate(point.x + (x - point.x) * distance, point.y + (y - point.y) * distance);
            const size = (.32 + .68 * ease(t * 2.5)) * (1 + .16 * distance);
            pen.scale(size, size);
            pen.translate(-point.x, -point.y);
            tree.seed.drawHeart();
            pen.restore();
            if (t < 1) requestAnimationFrame(transition);
            else finish();
        }
        requestAnimationFrame(transition);
    }

    const nickname = document.getElementById('nickname');
    const name = nickname.textContent;
    let typingTimer;

    function startCover() {
        if (!opened) {
            if (window.requestIdleCallback) window.requestIdleCallback(prepareLetter, { timeout: 500 });
            else setTimeout(prepareLetter, 0);
        }
        schedule();
        resize();
        addEventListener('resize', resize);
        if (reduced) return;
        frame = requestAnimationFrame(draw);
        let length = 0;
        let deleting = false;
        function typeName() {
            nickname.textContent = name.slice(0, length);
            if (length === name.length) deleting = true;
            if (!length) deleting = false;
            const pause = length === name.length ? 3000 : !length ? 600 : deleting ? 90 : 180;
            length += deleting ? -1 : 1;
            typingTimer = setTimeout(typeName, pause);
        }
        typeName();
    }

    document.getElementById('cover-back').addEventListener('click', () => {
        memories.suspend();
        main.hidden = true;
        intro.hidden = false;
        startCover();
        terminal.focus({ preventScroll: true });
    });

    setupFullscreen();
    const firstPhoto = album.querySelector('img');
    if (firstPhoto.complete) memories.prepareCover();
    else firstPhoto.addEventListener('load', memories.prepareCover, { once: true });
    playOpening(reduced, startCover);
    terminal.addEventListener('click', event => {
        event.preventDefault();
        if (swiped && event.detail) return;
        enterLetter();
    });
})();
