(() => {
    const intro = document.getElementById('intro');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rain = document.getElementById('rain');
    const ctx = rain.getContext('2d');
    const glyphs = '01ADPJ0308@#$%+<>/={}*';
    let streams, width, height, frame, lastDraw = 0;

    const { PI, sin, cos, random } = Math;
    const flower = document.getElementById('flower').getContext('2d');

    // 用花瓣上的相对位置计算褶皱、花脉和透光度，纹理只在载入时生成一次。
    function paintPetal(phase) {
        const sheet = document.createElement('canvas');
        sheet.width = 460;
        sheet.height = 520;
        const pen = sheet.getContext('2d');
        const pixels = pen.createImageData(460, 520);
        for (let y = 0; y < 520; y++) {
            const v = 1 - y / 520;
            const width = 208 * sin(PI * v ** 1.55) ** .52;
            const mid = 230 + 19 * sin(phase + 4 * v);
            for (let x = 0; x < 460; x++) {
                const u = (x - mid) / width;
                if (Math.abs(u) > 1) continue;
                const a = u * (1.7 - v) + .045 * sin(phase + 6 * v);
                const ridge = sin(17 * a + phase) + .55 * sin(36 * a + phase);
                const tip = v + .01 * sin(7 * a + phase) + .026 * Math.exp(-65 * a * a);
                const edge = Math.min((.979 - tip) * 520, width * (1 - Math.abs(u)));
                if (edge <= 0) continue;
                const vein = sin(95 * a + 2 * ridge) + .6 * sin(225 * a + phase);
                const fold = 13 * ridge + 8 * vein + 19 * sin(5 * a + phase) + 12 * (random() - .5);
                const rim = Math.max(Math.abs(u) ** 8, Math.exp(-edge / 8));
                const light = v ** .8 + .15 * rim;
                const i = 4 * (y * 460 + x);
                pixels.data[i] = 160 + 140 * light + fold * .44;
                pixels.data[i + 1] = 8 + 215 * light + fold;
                pixels.data[i + 2] = 55 + 161 * light + .83 * fold;
                pixels.data[i + 3] = (239 - 24 * v + 12 * ridge) * Math.min(1, edge);
            }
        }
        pen.putImageData(pixels, 0, 0);
        return sheet;
    }

    const textures = [0, 1.7, 3.8, 5].map(paintPetal);
    const petals = [];
    [9, 7, 6].forEach((count, row) => {
        for (let i = 0; i < count; i++) {
            petals.push({
                angle: i * PI * 2 / count + row * 1.18 + .09 * sin(i * 7),
                length: 1 - row * .22 + .075 * sin(i * 9 + row),
                delay: row * 380 + 450 * random(),
                texture: textures[(i + row) % textures.length]
            });
        }
    });

    const pollen = Array.from({ length: 112 }, (_, i) => ({
        angle: i * 2.4, length: 32 + 108 * random(), bend: 28 * (random() - .5)
    }));

    function resize() {
        const ratio = Math.min(devicePixelRatio, 2);
        width = intro.clientWidth;
        height = intro.clientHeight;
        rain.width = width * ratio;
        rain.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.font = '13px Consolas, monospace';
        streams = Array.from({ length: Math.ceil(width / 18) }, (_, i) => ({
            x: i * 18, y: Math.random() * (height + 550),
            speed: 30 + Math.random() * 100,
            light: (.22 + random() * .55) * Math.min(1, Math.abs(i * 18 / width - .5) * 2.2) ** 2
        }));
        if (reduced) draw(0);
    }

    function drawRain(delta) {
        ctx.clearRect(0, 0, width, height);
        for (const stream of streams) {
            stream.y = (stream.y + delta * stream.speed) % (height + 550);
            for (let i = 0; i < 34; i++) {
                const y = stream.y - i * 16;
                if (y < 0 || y > height + 16) continue;
                ctx.fillStyle = i ? '#25f286' : '#c0ffda';
                ctx.globalAlpha = stream.light * (1 - i / 34) ** 2;
                const index = Math.floor(stream.x * 3 + i * 13 + stream.y / 65);
                ctx.fillText(glyphs[index % glyphs.length], stream.x, y);
            }
        }
    }

    function ease(value) {
        const t = Math.max(0, Math.min(1, value));
        return t * t * (3 - 2 * t);
    }

    function drawFlower(time, exit) {
        const f = flower;
        f.clearRect(0, 0, 1200, 1200);
        f.save();
        f.translate(600, 600);
        f.rotate(-.26 + .035 * sin(time / 2000));
        f.scale(1, .86);
        for (const petal of petals) {
            const bloom = reduced ? 1 : ease((time - petal.delay) / 3800);
            const drift = ease(exit * 1.3 - petal.delay / 4000);
            const angle = petal.angle + .3 * (1 - bloom);
            const scale = petal.length * (1 - .78 * drift);
            f.save();
            f.globalAlpha = 1 - drift;
            f.rotate(angle);
            f.translate(0, -drift * 390);
            f.rotate(.18 * sin(angle * 3 + time / 2500) + drift * 1.8);
            f.scale(scale * (.31 + .69 * bloom), scale * (.40 + .6 * bloom));
            f.drawImage(petal.texture, -230, -520);
            f.restore();
        }

        f.globalAlpha = 1 - ease(exit * 2);
        const core = reduced ? 1 : .15 + .85 * ease((time - 800) / 3600);
        f.scale(core, core);
        for (const stamen of pollen) {
            f.save();
            f.rotate(stamen.angle);
            f.strokeStyle = '#ffeca7bc';
            f.lineWidth = 1.8;
            f.beginPath();
            f.moveTo(0, 0);
            f.quadraticCurveTo(stamen.bend, -stamen.length * .6, 0, -stamen.length);
            f.stroke();
            f.fillStyle = stamen.bend > 0 ? '#ffba46' : '#ffea9b';
            f.beginPath();
            f.ellipse(0, -stamen.length, 4, 7, stamen.angle, 0, PI * 2);
            f.fill();
            f.restore();
        }
        f.restore();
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
        if (reduced) return;

        // 预留整封信的空间，逐字显现时不改变树和计时器的位置。
        let index = 0;
        for (const paragraph of document.querySelectorAll('#code p')) {
            for (const node of Array.from(paragraph.childNodes)) {
                if (node.nodeType !== Node.TEXT_NODE) continue;
                const letters = document.createDocumentFragment();
                for (const char of node.data) {
                    const span = document.createElement('span');
                    span.textContent = char;
                    span.animate([{ opacity: 0 }, { opacity: 1 }], {
                        duration: 240, delay: 450 + index++ * 54, fill: 'backwards'
                    });
                    letters.append(span);
                }
                node.replaceWith(letters);
            }
        }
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
        drawRain(Math.min(delta, 100) / 1000);
        drawFlower(now - start, 0);
    }

    // 让树的种子从花心出现，移动到原版动画起点后再开始下落。
    function enterLetter() {
        cancelAnimationFrame(frame);
        removeEventListener('resize', resize);
        const canvas = document.getElementById('canvas');
        const tree = createTree(canvas);
        document.getElementById('main').hidden = false;
        const finish = () => {
            intro.remove();
            tree.ctx.clearRect(0, 0, canvas.width, canvas.height);
            growTree(tree);
        };
        if (reduced) return finish();

        intro.classList.add('opening');
        const clicked = performance.now();
        const point = tree.seed.heart.point;
        function transition(now) {
            const t = Math.min(1, (now - clicked) / 1450);
            const from = flower.canvas.getBoundingClientRect();
            const to = canvas.getBoundingClientRect();
            const x = (from.left + from.width / 2 - to.left) * canvas.width / to.width;
            const y = (from.top + from.height / 2 - to.top) * canvas.height / to.height;
            const distance = 1 - ease((t - .14) / .86);
            drawFlower(clicked - start, t);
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

    const start = performance.now();
    resize();
    addEventListener('resize', resize);
    if (!reduced) frame = requestAnimationFrame(draw);
    document.getElementById('terminal').addEventListener('click', event => {
        event.preventDefault();
        if (!intro.classList.contains('opening')) enterLetter();
    });
})();
