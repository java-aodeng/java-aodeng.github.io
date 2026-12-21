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
    // 兼容没有 UA 设备标识的内置浏览器，避免仅凭窗口宽度误判桌面端。
    const phone = navigator.userAgentData?.mobile || /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent)
        || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
    if (!phone) boot.querySelector('[data-phone-only]')?.remove();
    const lines = Array.from(boot.querySelectorAll('.readout span, .readout b'), node => ({
        node, text: node.textContent
    }));
    let width, height, frame, last = 0, done = false;

    function resize() {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        const ratio = Math.min(devicePixelRatio, 2);
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        columns.length = 0;
        const step = Math.round(14 * ratio);
        for (let left = 0; left < canvas.width; left += step) {
            columns.push({
                x: left / ratio, left, step, seed: Math.random() * 1000, speed: 47 + Math.random() * 91,
                size: 10 + Math.floor(Math.random() * 5), delay: Math.random() * .25
            });
        }
    }

    function drawRain(time, reveal) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#010705';
        ctx.fillRect(0, 0, width, height);
        const sweep = reveal * (height + 170) * 1.45;
        for (const { x, seed, speed, size } of columns) {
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
                    const index = Math.floor(seed + 17 * i + head / length + time / 360);
                    ctx.fillText(glyphs[index % glyphs.length], x, y);
                }
            }

        }

        // 用整数画布像素擦除相邻列，避免 125% 等缩放比例下残留半透明竖线。
        if (!reveal) return;
        ctx.save();
        const ratio = ctx.getTransform().a;
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'destination-out';
        for (const { left, step, delay } of columns) {
            if (reveal <= delay) continue;
            const trail = 110 * ratio;
            const y = (reveal - delay) * (canvas.height + trail) / .75 - trail;
            const fade = ctx.createLinearGradient(0, y, 0, y + trail);
            fade.addColorStop(0, '#000');
            fade.addColorStop(1, 'transparent');
            ctx.fillStyle = fade;
            ctx.fillRect(left, 0, step, canvas.height);
        }
        ctx.restore();
    }

    // 干扰只叠在画布仍有颜色的部分，跟随代码雨一起消失。
    function interfere(time) {
        const pulse = Math.max(0, Math.cos(time / 210)) ** 8;
        const strength = Math.max(1 - time / 520, .22 + .3 * pulse);
        const ratio = canvas.width / width;
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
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

    // 按顺序打完每一行，进度条和文字共用同一段时间。
    const lineDuration = 1500;
    const typingDuration = lines.length * lineDuration;
    function printRows(time) {
        lines.forEach(({ node, text }, index) => {
            const elapsed = time - index * lineDuration;
            if (elapsed < 0 || node.className === 'complete') return;
            const count = 1 + Math.floor(Math.min(1, elapsed / lineDuration) * (text.length - 1));
            if (node.textContent.length !== count) node.textContent = text.slice(0, count);
            node.className = elapsed >= lineDuration ? 'complete' : 'active';
        });
    }

    const holdDuration = 500;
    const revealDuration = 3500;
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
            const reveal = completedAt ? Math.max(0, now - completedAt - holdDuration) / revealDuration : 0;
            if (reveal >= 1) return finish();
            if (reveal > 0 && !boot.classList.contains('reveal')) {
                boot.classList.add('reveal');
                if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
            }
            drawRain(elapsed, reveal);
            interfere(elapsed);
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
