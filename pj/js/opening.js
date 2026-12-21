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

    intro.inert = true;
    const canvas = document.getElementById('matrix');
    const ctx = canvas.getContext('2d');
    const columns = [];
    const glyphs = '0101ADPJ0308{}<>/+=:;#$%789';
    const meter = boot.querySelector('output');
    const firstPhoto = intro.querySelector('#album img');
    const lines = Array.from(boot.querySelectorAll('.readout span, .readout b'), node => ({
        node, text: node.textContent
    }));
    let width, height, frame, last = 0, done = false;

    function resize() {
        width = boot.clientWidth;
        height = boot.clientHeight;
        const ratio = Math.min(devicePixelRatio, 2);
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        columns.length = 0;
        for (let x = 0; x < width; x += 14) {
            columns.push({
                x, seed: Math.random() * 1000, speed: 90 + Math.random() * 175,
                size: 10 + Math.floor(Math.random() * 5), delay: Math.random() * .25
            });
        }
    }

    function drawRain(time, reveal) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#010705';
        ctx.fillRect(0, 0, width, height);
        const sweep = reveal * (height + 170) * 1.45;
        for (const { x, seed, speed, size, delay } of columns) {
            ctx.font = size + 'px Consolas, monospace';
            const offset = seed + time * speed / 1000 + sweep;
            const length = 300 + seed % 235;
            const brightness = Math.min(1, .46 + .42 * (seed % 1) + reveal);
            for (let head = offset % length; head < height + length; head += length) {
                for (let i = 0; i < 24; i++) {
                    const y = head - i * 16;
                    if (y < 0 || y > height + 16) continue;
                    ctx.globalAlpha = brightness * (1 - i / 24) ** 2;
                    ctx.fillStyle = i === 0 ? '#ceffe6' : i < 5 ? '#4dffae' : '#14c977';
                    const index = Math.floor(seed + 17 * i + head / length + time / 190);
                    ctx.fillText(glyphs[index % glyphs.length], x, y);
                }
            }

            // 沿每列下落的前沿擦除画布，透明区域直接露出已加载的横屏封面。
            if (reveal <= delay) continue;
            const y = (reveal - delay) * (height + 110) / .75 - 110;
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'destination-out';
            const fade = ctx.createLinearGradient(0, y, 0, y + 110);
            fade.addColorStop(0, '#000');
            fade.addColorStop(1, 'transparent');
            ctx.fillStyle = fade;
            ctx.fillRect(x, 0, 14, height);
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#ffefbe';
            ctx.fillText(glyphs[Math.floor(seed) % glyphs.length], x, y + 60);
        }
    }

    // 信号干扰仅用于文字阶段，揭开照片后不再绘制。
    function interfere(time) {
        const pulse = Math.max(0, Math.cos(time / 210)) ** 8;
        const strength = Math.max(1 - time / 520, .22 + .3 * pulse);
        const ratio = canvas.width / width;
        ctx.save();
        for (let i = 0; i < 3 + Math.floor(9 * strength); i++) {
            const y = Math.random() * height;
            const strip = 3 + Math.random() * height * .075 * strength;
            const shift = (Math.random() - .5) * 110 * strength;
            ctx.globalAlpha = Math.min(.95, strength * 1.8);
            ctx.drawImage(canvas, 0, y * ratio, canvas.width, strip * ratio, shift, y, width, strip);
            ctx.globalAlpha = .4 * strength;
            ctx.fillStyle = i % 3 ? '#25ffcc' : '#ff3981';
            ctx.fillRect(shift, y, width, 1 + Math.random() * 3);
        }
        const scan = (time / 1700 % 1) * height;
        for (let i = 0; i < width * (.35 + .65 * strength); i++) {
            ctx.globalAlpha = Math.random() * strength;
            ctx.fillStyle = i % 4 ? '#aaffdf' : '#5dbdff';
            ctx.fillRect(Math.random() * width, scan + (Math.random() - .5) * 42, 1 + Math.random() * 14, 1);
        }
        ctx.restore();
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

    // 提示和结果共用进度，让长短不同的八行同时开始、同时结束。
    const typingDuration = 1600;
    function printRows(time) {
        const fraction = Math.min(1, time / typingDuration);
        lines.forEach(({ node, text }) => {
            if (node.className === 'complete') return;
            const count = 1 + Math.floor(fraction * (text.length - 1));
            if (node.textContent.length !== count) node.textContent = text.slice(0, count);
            node.className = fraction === 1 ? 'complete' : 'active';
        });
    }

    const revealDuration = 3000;
    let completedAt;
    function step(now) {
        if (now - last >= 33) {
            last = now;
            const elapsed = now - start;
            const time = Math.max(0, elapsed - 520);
            if (time > 0) printRows(time);
            if (!completedAt && time >= typingDuration && (firstPhoto.complete || time >= typingDuration + 3000)) {
                completedAt = now;
            }
            const progress = completedAt ? 1 : Math.min(.99, time / typingDuration);
            meter.value = Math.round(progress * 100) + '%';
            boot.style.setProperty('--progress', progress);
            const reveal = completedAt ? Math.max(0, (now - completedAt - 1500) / revealDuration) : 0;
            if (reveal >= 1) return finish();
            if (reveal > 0) boot.classList.add('reveal');
            drawRain(elapsed, reveal);
            if (reveal === 0) interfere(elapsed);
        }
        frame = requestAnimationFrame(step);
    }

    boot.addEventListener('click', finish);
    document.addEventListener('keydown', skip);
    window.addEventListener('resize', resize);
    resize();
    const start = performance.now();
    step(start);
}
