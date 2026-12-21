const memories = (() => {
    if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.register('./photo-cache.js').catch(() => {
            // 无法注册时仍使用浏览器自身的图片缓存。
        });
    }

    const song = document.getElementById('song');
    const sounds = document.querySelectorAll('.sound');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const portrait = matchMedia(document.querySelector('#album source').media);
    const rotated = matchMedia('(orientation: portrait) and (max-width: 600px)');
    const gallery = document.getElementById('memories');
    const nav = document.getElementById('chapters');
    const stage = document.getElementById('stage');
    const verse = document.getElementById('verse');
    const play = document.getElementById('play');
    const prev = document.getElementById('prev');
    const next = document.getElementById('next');
    const status = document.getElementById('photo-status');
    const message = status.querySelector('[role="status"]');
    const retry = document.getElementById('retry');
    let busy = false, slowTimer;

    function setPlayback(button, playing, label) {
        button.classList.toggle('on', playing);
        button.title = (playing ? '暂停' : '播放') + label;
        button.setAttribute('aria-label', button.title);
    }

    function syncMusic() {
        sounds.forEach(button => setPlayback(button, !song.paused, '音乐'));
    }

    async function startMusic() {
        if (!song.hasAttribute('src')) song.src = song.dataset.src;
        else if (song.error) song.load();
        try {
            await song.play();
        } catch {
            syncMusic();
        }
    }

    song.volume = .25;
    song.addEventListener('play', syncMusic);
    song.addEventListener('pause', syncMusic);
    sounds.forEach(button => button.addEventListener('click', () => {
        if (song.paused) startMusic();
        else song.pause();
    }));

    // 每组在横屏共用一页，竖屏展开成单张。沿用封面已经压缩的 8 张照片。
    const covers = { 6: 'wide-2', 8: 'tall-2', 13: 'tall-1', 15: 'wide-1',
        22: 'tall-3', 24: 'wide-3', 27: 'tall-4', 30: 'wide-4' };
    const chapters = [
        { name: '初见', line: '人海之中，偏偏遇见了你。', groups: [[1, 2, 3], [4, 5, 7], [6], [8, 9, 10]] },
        { name: '心动', line: '从此，目光有了归处。', groups: [[11, 12, 13], [14, 16], [15], [17, 18, 19]] },
        { name: '相伴', line: '一起把平凡的日子过成喜欢的样子。', groups: [[20, 21, 22], [24], [23, 25, 26]] },
        { name: '余生', line: '愿世间有颗无忧树，愿你我永远同路。', groups: [[27, 28], [29, 31, 32], [30], [33, 35], [34]] }
    ];
    const pad = n => String(n).padStart(2, '0');
    const photo = n => 'photos/' + (covers[n] || 'memory-' + pad(n)) + '.webp';
    const wideCover = [15, 6, 24, 34];
    const tallCover = [13, 8, 27, 34];
    let pages, current = 0, version = 0, timer;
    let playing = !reduced;

    function arrange() {
        resetLoad();
        const anchor = pages?.[current].photos[0] || 1;
        pages = chapters.flatMap(chapter => {
            const groups = portrait.matches ? chapter.groups.flat().map(n => [n]) : chapter.groups;
            return groups.map(photos => ({ chapter, photos }));
        });
        current = pages.findIndex(page => page.photos.includes(anchor));
    }

    const allPhotos = chapters.flatMap(chapter => chapter.groups.flat());
    let pending = new Set();
    const warmed = new Set();
    const loading = new Set();
    const parallel = navigator.connection?.effectiveType?.includes('2g') ? 1 : 3;

    // 首图就绪后按封面、相册顺序填满空闲下载位，翻页期间优先满足用户请求。
    function pump() {
        if (busy || document.hidden || navigator.connection?.saveData) return;
        while (loading.size < parallel && pending.size) {
            const n = pending.values().next().value;
            pending.delete(n);
            if (warmed.has(n) || loading.has(n)) continue;
            loading.add(n);
            const image = new Image();
            image.fetchPriority = 'low';
            image.onload = image.onerror = event => {
                loading.delete(n);
                if (event.type === 'load') warmed.add(n);
                pump();
            };
            image.src = photo(n);
        }
        // 只预缓冲，不自动播放，也不打断提前手动开启的音乐。
        if (warmed.size === allPhotos.length && !loading.size && !song.hasAttribute('src')) {
            song.preload = 'auto';
            song.src = song.dataset.src;
            song.load();
        }
    }

    function preload(photos) {
        pending = new Set([...photos, ...pending]);
        pump();
    }

    function preparePhotos() {
        const slides = portrait.matches ? tallCover : wideCover;
        preload([...slides.slice(1), ...allPhotos]);
    }

    function schedule() {
        clearTimeout(timer);
        setPlayback(play, playing, '轮播');
        if (gallery.open && playing && !document.hidden && !busy && status.hidden) {
            timer = setTimeout(() => show(current + 1), 6000);
        }
    }

    // 同一时间只允许一次翻页，所有输入方式都先检查加载状态。
    function setBusy(value) {
        busy = value;
        stage.setAttribute('aria-busy', String(value));
        prev.disabled = next.disabled = value;
        for (const chapter of chapters) chapter.button.disabled = value;
    }

    function resetLoad() {
        version++;
        clearTimeout(timer);
        clearTimeout(slowTimer);
        setBusy(false);
        status.hidden = true;
    }

    async function show(index) {
        if (busy || !gallery.open) return;
        const target = (index + pages.length) % pages.length;
        const { chapter, photos } = pages[target];
        const token = ++version;
        clearTimeout(timer);
        setBusy(true);
        setPlayback(play, playing, '轮播');
        status.hidden = false;
        retry.hidden = true;
        let loaded = 0;
        const progress = () => {
            message.textContent = '正在加载第 ' + (target + 1) + ' 页' +
                (photos.length > 1 ? ' · ' + loaded + ' / ' + photos.length : '');
        };
        progress();
        slowTimer = setTimeout(() => {
            message.textContent = '第 ' + (target + 1) + ' 页加载较慢';
            retry.hidden = false;
        }, 8000);
        retry.onclick = () => {
            resetLoad();
            show(target);
        };

        const sheet = document.createElement('div');
        sheet.className = 'spread';
        const images = photos.map(n => {
            const image = new Image();
            image.alt = chapter.name + ' · ' + pad(n);
            image.draggable = false;
            image.fetchPriority = 'high';
            image.src = photo(n);
            sheet.append(image);
            return image.decode().then(() => {
                if (token !== version) return;
                loaded++;
                if (retry.hidden) progress();
            });
        });
        try {
            await Promise.all(images);
        } catch {
            if (token !== version) return;
            resetLoad();
            playing = false;
            setPlayback(play, false, '轮播');
            message.textContent = '第 ' + (target + 1) + ' 页加载失败';
            status.hidden = false;
            retry.hidden = false;
            return;
        }
        if (token !== version) return;

        // 照片全部就绪后再一起替换画面、页码和章节。
        resetLoad();
        current = target;
        photos.forEach(n => warmed.add(n));
        stage.replaceChildren(sheet);
        verse.textContent = chapter.line;
        document.getElementById('counter').textContent = pad(current + 1) + ' / ' + pad(pages.length);
        chapters.forEach(item => item.button.setAttribute('aria-current', String(item === chapter)));
        schedule();
        preload(pages[(current + 1) % pages.length].photos);
    }

    chapters.forEach(chapter => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = chapter.name;
        button.onclick = () => show(pages.findIndex(page => page.chapter === chapter));
        chapter.button = button;
        nav.append(button);
    });
    document.querySelectorAll('.browse').forEach(button => {
        button.onclick = () => {
            arrange();
            gallery.showModal();
            show(current);
        };
    });
    document.getElementById('to-letter').onclick = () => gallery.close();
    gallery.addEventListener('close', () => {
        resetLoad();
        pump();
    });
    portrait.addEventListener('change', () => {
        if (!gallery.open) return;
        arrange();
        show(current);
    });
    document.addEventListener('visibilitychange', () => {
        pump();
        if (gallery.open) schedule();
    });

    prev.onclick = () => show(current - 1);
    next.onclick = () => show(current + 1);
    play.onclick = () => {
        playing = !playing;
        if (!busy && !status.hidden) {
            retry.click();
            return;
        }
        schedule();
    };
    gallery.addEventListener('keydown', event => {
        if (event.repeat) return;
        if (event.key === 'ArrowRight') show(current + 1);
        if (event.key === 'ArrowLeft') show(current - 1);
    });

    // 手机竖握时页面顺时针旋转，触点要换算回横向画面中的坐标。
    function scenePoint(element, { clientX, clientY }) {
        const box = element.getBoundingClientRect();
        if (rotated.matches) {
            return { x: clientY - box.top, y: box.right - clientX, width: box.height, height: box.width };
        }
        return { x: clientX - box.left, y: clientY - box.top, width: box.width, height: box.height };
    }

    let start;
    stage.addEventListener('pointerdown', event => {
        stage.setPointerCapture(event.pointerId);
        start = scenePoint(stage, event);
    });
    stage.addEventListener('pointerup', event => {
        if (busy || !start) return;
        const end = scenePoint(stage, event);
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
            show(current + (dx < 0 ? 1 : -1));
        } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
            const position = end.x / end.width;
            if (position < .33) prev.click();
            else if (position > .67) next.click();
            else play.click();
        }
    });

    function reveal() {
        for (const n of [8, 13, 27]) {
            const print = new Image();
            print.src = photo(n);
            print.alt = '';
            document.querySelector('.prints').append(print);
        }
        document.querySelector('.keepsake').hidden = false;
    }

    return {
        scenePoint, reveal, preparePhotos,
        coverPhoto(index, vertical) {
            return photo((vertical ? tallCover : wideCover)[index]);
        },
        suspend() {
            song.pause();
        }
    };
})();
