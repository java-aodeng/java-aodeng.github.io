// 全屏需要手势触发。微信等内置浏览器可能不提供接口，也可能在请求时拒绝。
function setupFullscreen() {
    const button = document.getElementById('fullscreen');
    if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return;
    function sync() {
        const active = Boolean(document.fullscreenElement);
        button.title = active ? '退出全屏' : '进入全屏';
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(active));
    }
    sync();
    button.hidden = false;
    document.addEventListener('fullscreenchange', sync);
    button.addEventListener('click', async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            button.hidden = true;
        }
    });
}

function playOpening(reduced, onReady) {
    const boot = document.getElementById('boot');
    const intro = document.getElementById('intro');
    if (reduced) {
        boot.remove();
        onReady();
        return;
    }

    let brief = false;
    try {
        const key = 'pj.lastOpening';
        const now = Date.now();
        brief = now - Number(localStorage.getItem(key)) < 600000;
        localStorage.setItem(key, String(now));
    } catch {
        // 禁用存储时仍可观看完整片头。
    }
    intro.inert = true;
    boot.classList.toggle('brief', brief);
    const matrix = document.getElementById('matrix');
    const rain = matrix.getContext('2d');
    const heart = document.getElementById('cipher').getContext('2d');
    const caption = document.getElementById('loading-story');
    const text = caption.textContent;
    const meter = boot.querySelector('output');
    const fields = Array.from(boot.querySelectorAll('.decrypt b'), node => ({
        node, value: node.textContent
    }));
    const glyphs = 'ADPJ0138579{}<>#';
    const randomGlyph = () => glyphs[Math.floor(Math.random() * glyphs.length)];
    const columns = [];
    let frame, last = 0, done = false;

    function resize() {
        matrix.width = boot.clientWidth;
        matrix.height = boot.clientHeight;
        rain.font = '13px Consolas, monospace';
        columns.length = 0;
        for (let x = 0; x < matrix.width; x += 18) {
            columns.push({ x, speed: 100 + Math.random() * 270, y: Math.random() * (matrix.height + 390) });
        }
    }

    // 代码雨集中在两侧，在中间给标题和状态文字留出暗区。
    function drawRain(time, warmth) {
        const { width, height } = matrix;
        rain.clearRect(0, 0, width, height);
        rain.fillStyle = warmth ? '#ffe4a8' : '#5df8bc';
        for (const column of columns) {
            const strength = Math.abs(column.x / width - .5) ** 2 * 2.4;
            const y = (column.y + time * column.speed / 1000) % (height + 390);
            for (let i = 0; i < 24; i++) {
                rain.globalAlpha = strength * (1 - i / 24) ** 2;
                const index = Math.floor(column.x + i * 7 + y / 65);
                rain.fillText(glyphs[index % glyphs.length], column.x, y - i * 16);
            }
        }
    }

    // 字符按心形曲线分布，起初从乱序位置聚拢，结尾向外散开。
    const points = Array.from({ length: 1100 }, () => {
        const angle = Math.random() * Math.PI * 2;
        const radius = 14.8 * (1 - Math.random() ** 2 * .88);
        return {
            x: radius * 16 * Math.sin(angle) ** 3,
            y: radius * (13 * Math.cos(angle) - 5 * Math.cos(2 * angle)
                - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)),
            drift: Math.random() * 2 - 1,
            glyph: randomGlyph()
        };
    });

    function drawHeart(time, warmth, scatter) {
        heart.clearRect(0, 0, 640, 480);
        heart.font = '17px Consolas, monospace';
        const pulse = 1 + .025 * Math.sin(time / 145);
        for (const dot of points) {
            const scale = pulse + scatter * (1 + dot.drift);
            heart.fillStyle = dot.drift > .68 ? '#fff8dc' : warmth ? '#ffd790' : '#41ffb4';
            heart.globalAlpha = (.63 + .28 * Math.sin(dot.x + time / 160)) * (1 - scatter);
            heart.fillText(dot.glyph, 315 + dot.x * scale + dot.drift * scatter * 260, 216 - dot.y * scale);
        }
    }

    function finish() {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', resize);
        document.removeEventListener('keydown', skip);
        boot.remove();
        intro.inert = false;
        onReady();
    }
    function skip(event) {
        if (event.key === 'Escape' || event.key === 'Enter') finish();
    }

    const firstPhoto = intro.querySelector('#album img');
    const start = performance.now();
    function render(now) {
        const time = now - start;
        const end = brief ? 1000 : 3500;
        const warming = brief || time >= 1650;
        const authorized = time >= (brief ? 670 : 2820);
        const step = authorized ? 'granted' : warming ? 'guide' : time < 550 ? 'startup' : 'decrypt';
        const progress = Math.min(1, time / (brief ? 660 : 2800));
        if (boot.dataset.step !== step) boot.dataset.step = step;
        boot.classList.toggle('warm', warming);
        if (step === 'decrypt') {
            fields.forEach(({ node, value }, i) => {
                const count = Math.floor((time - 550 - i * 80) / 410 * value.length);
                node.textContent = Array.from(value, (char, j) => j < count ? char : randomGlyph()).join('');
            });
        }
        if (step === 'guide') {
            caption.textContent = brief ? text : text.slice(0, 1 + Math.floor((time - 1650) / 48));
        }
        meter.value = Math.round(progress * 100) + '%';
        boot.style.setProperty('--progress', progress);
        drawRain(time, warming);

        // 给慢网首图一点余量。超时或点按都能继续进入封面。
        const ready = firstPhoto.complete || time > end + 1800;
        const fade = brief ? 190 : 380;
        if (ready && time >= end - fade && !boot.classList.contains('depart')) {
            boot.classList.add('depart');
            setTimeout(finish, fade);
        }
        const scatter = Math.max(brief ? 0 : 1 - time / 650,
            ready ? Math.min(1, (time - end + fade) / fade) : 0);
        drawHeart(time, warming, Math.max(0, scatter));
    }

    function step(now) {
        if (now - last >= 33) {
            last = now;
            render(now);
        }
        frame = requestAnimationFrame(step);
    }
    boot.addEventListener('click', finish);
    document.addEventListener('keydown', skip);
    window.addEventListener('resize', resize);
    resize();
    render(start);
    frame = requestAnimationFrame(step);
}
