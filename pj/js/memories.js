const memories = (() => {
    const song = document.getElementById('song');
    const sounds = document.querySelectorAll('.sound');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const portrait = matchMedia('(orientation: portrait)');
    const gallery = document.getElementById('memories');
    const nav = document.getElementById('chapters');
    const stage = document.getElementById('stage');
    const verse = document.getElementById('verse');
    const play = document.getElementById('play');
    let resumeMusic = false;

    function setPlayback(button, playing, label) {
        button.classList.toggle('on', playing);
        button.title = (playing ? '暂停' : '播放') + label;
        button.setAttribute('aria-label', button.title);
    }

    function syncMusic() {
        sounds.forEach(button => setPlayback(button, !song.paused, '音乐'));
    }

    async function startMusic() {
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
    let pages, current = 0, version = 0, timer;
    let playing = !reduced;

    function arrange() {
        const anchor = pages?.[current].photos[0] || 1;
        pages = chapters.flatMap(chapter => {
            const groups = portrait.matches ? chapter.groups.flat().map(n => [n]) : chapter.groups;
            return groups.map(photos => ({ chapter, photos }));
        });
        current = pages.findIndex(page => page.photos.includes(anchor));
    }

    function schedule() {
        clearTimeout(timer);
        setPlayback(play, playing, '轮播');
        if (gallery.open && playing && !document.hidden) {
            timer = setTimeout(() => show(current + 1), 6000);
        }
    }

    async function show(index) {
        clearTimeout(timer);
        const token = ++version;
        current = (index + pages.length) % pages.length;
        const { chapter, photos } = pages[current];
        const sheet = document.createElement('div');
        sheet.className = 'spread';
        const images = photos.map(n => {
            const image = new Image();
            image.alt = chapter.name + ' · ' + pad(n);
            image.draggable = false;
            image.src = photo(n);
            sheet.append(image);
            return image;
        });
        try {
            await Promise.all(images.map(image => image.decode()));
        } catch {
            if (token !== version) return;
            sheet.textContent = '照片未能加载';
        }
        if (token !== version) return;
        stage.replaceChildren(sheet);
        verse.textContent = chapter.line;
        document.getElementById('counter').textContent = pad(current + 1) + ' / ' + pad(pages.length);
        chapters.forEach(item => item.button.setAttribute('aria-current', String(item === chapter)));
        schedule();
        if (!reduced && !navigator.connection?.saveData) {
            for (const n of pages[(current + 1) % pages.length].photos) {
                const next = new Image();
                next.fetchPriority = 'low';
                next.src = photo(n);
            }
        }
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
        version++;
        clearTimeout(timer);
    });
    portrait.addEventListener('change', () => {
        if (!gallery.open) return;
        arrange();
        show(current);
    });
    document.addEventListener('visibilitychange', () => {
        if (gallery.open) schedule();
    });

    document.getElementById('prev').onclick = () => show(current - 1);
    document.getElementById('next').onclick = () => show(current + 1);
    play.onclick = () => {
        playing = !playing;
        schedule();
    };
    gallery.addEventListener('keydown', event => {
        if (event.key === 'ArrowRight') show(current + 1);
        if (event.key === 'ArrowLeft') show(current - 1);
    });

    let startX, startY;
    stage.addEventListener('pointerdown', event => {
        stage.setPointerCapture(event.pointerId);
        startX = event.clientX;
        startY = event.clientY;
    });
    stage.addEventListener('pointerup', event => {
        const dx = event.clientX - startX;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(event.clientY - startY)) {
            show(current + (dx < 0 ? 1 : -1));
        } else if (Math.abs(dx) < 8 && Math.abs(event.clientY - startY) < 8) {
            play.click();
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
        reveal, startMusic,
        suspend() {
            resumeMusic = !song.paused;
            song.pause();
        },
        resume() {
            if (resumeMusic) startMusic();
        }
    };
})();
