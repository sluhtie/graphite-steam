/*
 * Points shop (store.steampowered.com/points): a Graphite page on top of
 * Valve's React shop (Graphite 2.0, included into shell.js).
 *
 * - Steam's comic banner becomes a banner of its own: title, balance with the
 *   points coin, links, and a slanted mosaic of the items currently in the shop.
 * - The shop's left menu column becomes a row of category chips under the
 *   banner (they click the original links, so the shop's own routing stays),
 *   and the content gets the full width.
 * - Item cards, rows and featured sections get Graphite surfaces.
 *
 * Valve's class names are hashed per build, so every part is found by its
 * structure and marked with data-gr-ps; the CSS below styles those marks.
 */
(() => {
	if (location.hostname !== 'store.steampowered.com' || !location.pathname.startsWith('/points')) return;
/* @include locale.js */
	const catalogs = /* @locales points */ {};
	const T = texts(catalogs, pageLanguage(), 'points');
	// Steam's label next to the balance (menu column and item dialog)
	const BALANCE = /^(ihre punkte|ihr guthaben|your points|your balance|tus puntos|tu saldo|vos points|votre solde|point\(s\) restant\(s\)|ваши очки|ваш баланс)$/i;
	const css = `
		html:not(.gr-ps-off) [data-gr-ps="banner"], html:not(.gr-ps-off):has(.gr-ps-cats) [data-gr-ps="nav"] { display: none !important; }
		html.gr-ps-off .gr-ps-hero, html.gr-ps-off .gr-ps-cats { display: none !important; }
		/* one wide, centred column instead of menu + 1070px column */
		[data-gr-ps="layout"] { justify-content: center !important; position: relative; z-index: 0; background: var(--gr-bg) !important; }
		/* banner and chips as wide as Steam's sections (fixed width, measured) */
		.gr-ps-hero, .gr-ps-cats { width: var(--gr-ps-w, 100%); max-width: 100%; box-sizing: border-box; flex: none; }
		[data-gr-ps="main"], [data-gr-ps="main"] > div { box-sizing: border-box; width: 100% !important; max-width: 1240px !important; }
		[data-gr-ps="main"] { flex: 1 1 auto !important; margin: 0 auto !important; padding: 0 24px !important; }

		/* banner */
		.gr-ps-hero { position: relative; box-sizing: border-box; height: 300px; margin: 24px 0 18px; border: 1px solid var(--gr-border); border-radius: 16px; overflow: hidden; font-family: var(--gr-font); color: var(--gr-text);
			background: radial-gradient(90% 120% at 100% 0%, color-mix(in srgb, var(--gr-accent) 26%, transparent) 0%, transparent 60%), radial-gradient(60% 90% at 0% 100%, color-mix(in srgb, var(--gr-accent) 10%, transparent) 0%, transparent 70%), var(--gr-surface-2); }
		.gr-ps-mosaic { position: absolute; top: -70px; right: -60px; width: 70%; height: 460px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; transform: rotate(-10deg); pointer-events: none;
			-webkit-mask-image: linear-gradient(to right, transparent 0%, #000 38%); mask-image: linear-gradient(to right, transparent 0%, #000 38%); }
		.gr-ps-mosaic span { aspect-ratio: 1; border-radius: 14px; overflow: hidden; background: rgba(255,255,255,.04); box-shadow: 0 12px 30px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.08); }
		.gr-ps-mosaic span:nth-child(5n+2), .gr-ps-mosaic span:nth-child(5n+4) { transform: translateY(46px); }
		.gr-ps-mosaic img { width: 100%; height: 100%; object-fit: cover; display: block; }
		.gr-ps-hero::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, color-mix(in srgb, var(--gr-surface-2) 96%, transparent) 0%, color-mix(in srgb, var(--gr-surface-2) 70%, transparent) 42%, transparent 70%); }
		.gr-ps-hero-text { position: relative; z-index: 1; box-sizing: border-box; height: 100%; max-width: 560px; padding: 34px 36px; display: flex; flex-direction: column; justify-content: flex-end; gap: 10px; }
		.gr-ps-kicker { color: var(--gr-accent); font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
		.gr-ps-hero h1 { margin: 0; color: var(--gr-text); font-size: 34px; font-weight: 700; letter-spacing: -.035em; line-height: 1.1; text-transform: none; }
		.gr-ps-hero p { margin: 0 0 6px; color: var(--gr-text-2); font-size: 14px; line-height: 1.5; }
		.gr-ps-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
		.gr-ps-balance { height: 40px; box-sizing: border-box; padding: 0 14px 0 8px; display: flex; align-items: center; gap: 8px; border-radius: 999px; background: rgba(11,11,13,.55); border: 1px solid rgba(255,255,255,.1); }
		/* (narrow windows: Steam doesn't have the balance on every page there) */
		.gr-ps-balance:not(.gr-known) { display: none; }
		.gr-ps-balance svg { width: 26px; height: 26px; flex: none; }
		.gr-ps-balance b { color: var(--gr-text); font-size: 17px; font-weight: 700; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
		.gr-ps-balance span { color: var(--gr-text-3); font-size: 12.5px; }
		.gr-ps-hero a.gr-ps-btn { height: 40px; padding: 0 16px; display: inline-flex; align-items: center; border-radius: 10px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.12); color: var(--gr-text) !important; font-size: 13px; font-weight: 500; text-decoration: none; transition: background .15s ease; }
		.gr-ps-hero a.gr-ps-btn:hover { background: rgba(255,255,255,.14); }
		/* category pages: compact, the category as title */
		.gr-ps-hero.gr-ps-compact { height: 210px; }
		.gr-ps-compact .gr-ps-hero-text { padding: 26px 32px; }
		.gr-ps-compact h1 { font-size: 28px; }
		.gr-ps-compact p { display: none; }
		.gr-ps-compact .gr-ps-mosaic { top: -110px; }
		/* narrow windows: the items stay clear of the text */
		@media (max-width: 910px) {
			.gr-ps-mosaic { -webkit-mask-image: linear-gradient(to right, transparent 52%, #000 90%); mask-image: linear-gradient(to right, transparent 52%, #000 90%); }
			.gr-ps-hero p { max-width: 400px; }
		}

		/* category chips (the shop's menu) */
		.gr-ps-cats { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0 0 26px; font-family: var(--gr-font); }
		.gr-ps-cats i { width: 1px; height: 18px; margin: 0 6px; background: var(--gr-border); }
		.gr-ps-cats button { height: 32px; padding: 0 13px; border: 1px solid var(--gr-border); border-radius: 999px; background: var(--gr-surface-2); color: var(--gr-text-2); font: inherit; font-size: 12.5px; cursor: pointer; transition: background .15s ease, color .15s ease, border-color .15s ease; }
		.gr-ps-cats input { box-sizing: border-box; width: 240px; height: 32px; margin-left: auto; padding: 0 13px; border: 1px solid var(--gr-border); border-radius: 999px; outline: none; background: var(--gr-surface-2); color: var(--gr-text); font: inherit; font-size: 12.5px; }
		.gr-ps-cats input:focus { border-color: color-mix(in srgb, var(--gr-accent) 55%, transparent); }
		.gr-ps-cats button:hover { background: var(--gr-surface-3, #1c1c22); color: var(--gr-text); }
		.gr-ps-cats button.gr-on { border-color: transparent; background: var(--gr-text); color: var(--gr-bg); font-weight: 600; }

		/* featured sections: dark cards instead of blue-tinted banners */
		[data-gr-ps="feature"] > * { align-self: flex-start !important; }
		[data-gr-ps="feature"] { flex-direction: column !important; align-items: stretch !important; gap: 14px; border: 1px solid var(--gr-border) !important; border-radius: 16px !important; overflow: hidden; box-shadow: none !important; }
		[data-gr-ps="featuretitle"] { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 22px !important; font-weight: 700 !important; letter-spacing: -.02em !important; -webkit-text-fill-color: currentColor !important; background: none !important; }

		/* rows: title, "show all", line, arrows */
		[data-gr-ps="rowtitle"] { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 16px !important; font-weight: 600 !important; letter-spacing: -.01em !important; text-transform: none !important; }
		[data-gr-ps="pill"] { height: 26px; padding: 0 10px !important; border: 0 !important; border-radius: 999px !important; background: var(--gr-surface-2) !important; background-image: none !important; color: var(--gr-text-2) !important; font-family: var(--gr-font) !important; font-size: 12px !important; letter-spacing: 0 !important; text-transform: none !important; }
		[data-gr-ps="pill"]:hover { background: var(--gr-surface-3, #1c1c22) !important; color: var(--gr-text) !important; }
		[data-gr-ps="rowline"] { background: var(--gr-border) !important; opacity: 1 !important; }

		/* item cards */
		[data-gr-ps="card"] { border: 1px solid var(--gr-border) !important; border-radius: 12px !important; overflow: hidden; background: var(--gr-surface-2) !important; box-shadow: none !important; transition: transform .18s ease, border-color .18s ease, background .18s ease !important; }
		[data-gr-ps="card"]:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--gr-text) 18%, transparent) !important; background: var(--gr-surface-3, #1c1c22) !important; }
		[data-gr-ps="cardinfo"] { background: transparent !important; background-image: none !important; }
		[data-gr-ps="cardname"] { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 13px !important; font-weight: 500 !important; letter-spacing: 0 !important; text-transform: none !important; background: none !important; -webkit-text-fill-color: currentColor !important; }
		[data-gr-ps="price"] { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-weight: 600 !important; font-variant-numeric: tabular-nums; }

		/* item dialog (click on an item) */
		.gr-ps-modal { font-family: var(--gr-font) !important; }
		.gr-ps-modal .ModalPosition_TopBar { display: none !important; }
		[data-gr-ps="mcard"] { border: 1px solid var(--gr-border) !important; border-radius: 16px !important; overflow: hidden; background: var(--gr-surface-2) !important; background-image: none !important; box-shadow: 0 24px 64px rgba(0,0,0,.55) !important; }
		[data-gr-ps="mtitle"], [data-gr-ps="mtitle"] * { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 22px !important; font-weight: 700 !important; letter-spacing: -.02em !important; text-transform: none !important; }
		[data-gr-ps="mtype"] { margin-top: 2px; color: var(--gr-text-2) !important; font-size: 14px !important; }
		[data-gr-ps="mgame"], [data-gr-ps="mgame"] * { color: var(--gr-text-3) !important; font-size: 13px !important; }
		/* balance: the same pill as in the banner (coin, number, "points") */
		[data-gr-ps="mbal"] { display: flex !important; align-items: center !important; align-self: flex-start !important; gap: 8px; height: 40px !important; box-sizing: border-box; margin: 0 !important; padding: 0 14px 0 7px !important; border-radius: 999px !important; background: rgba(11,11,13,.55) !important; background-image: none !important; border: 1px solid rgba(255,255,255,.1) !important; box-shadow: none !important; }
		[data-gr-ps="mbal"] > svg { width: 26px !important; height: 26px !important; margin: 0 !important; flex: none; }
		[data-gr-ps="mbal"] > div { display: flex !important; align-items: baseline; gap: 6px; }
		[data-gr-ps="mbal"] > div > div:first-child { display: none !important; }
		[data-gr-ps="mbal"] > div > div:last-child { color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 17px !important; font-weight: 700 !important; line-height: 1 !important; letter-spacing: -.01em !important; font-variant-numeric: tabular-nums; }
		[data-gr-ps="mbal"] > div::after { content: '${T.points}'; color: var(--gr-text-3); font-size: 12.5px; }
		[data-gr-ps="mprev"] { margin: 4px 0 0 !important; border: 1px solid var(--gr-border) !important; border-radius: 12px !important; overflow: hidden !important; background: var(--gr-bg) !important; }
		[data-gr-ps="mprev"] iframe { display: block; width: 200% !important; border: 0 !important; }
		[data-gr-ps="mlink"] { display: flex; justify-content: flex-end; height: auto !important; margin: 8px 0 14px !important; }
		[data-gr-ps="mlink"] a { color: var(--gr-text-3) !important; font-size: 12.5px !important; text-decoration: none !important; }
		[data-gr-ps="mlink"] a:hover { color: var(--gr-accent) !important; }
		[data-gr-ps="mlist"] { border: 1px solid var(--gr-border) !important; border-radius: 12px !important; overflow: hidden; }
		[data-gr-ps="mhead"], [data-gr-ps="mitem"] { margin: 0 !important; padding: 10px 12px !important; background: transparent !important; border-top: 1px solid var(--gr-border) !important; }
		[data-gr-ps="mhead"] { border-top: 0 !important; background: rgba(255,255,255,.025) !important; }
		[data-gr-ps="mitem"] { padding-left: 28px !important; }
		[data-gr-ps="mhead"] > div:first-child, [data-gr-ps="mitem"] > div:first-child { border-radius: 10px !important; border: 0 !important; background: var(--gr-bg) !important; overflow: hidden; }
		[data-gr-ps="mhead"] > div:first-child img, [data-gr-ps="mitem"] > div:first-child img { object-fit: cover; }
		[data-gr-ps="mhead"] > div:last-child > div:first-child, [data-gr-ps="mitem"] > div:last-child > div:first-child { color: var(--gr-text) !important; font-size: 13.5px !important; font-weight: 600 !important; }
		[data-gr-ps="mhead"] > div:last-child > div:last-child, [data-gr-ps="mitem"] > div:last-child > div:last-child { color: var(--gr-text-3) !important; font-size: 12px !important; }
		[data-gr-ps="mtext"] { margin: 22px 0 0 !important; }
		[data-gr-ps="mdesc"] { margin: 0 !important; color: var(--gr-text-2) !important; font-size: 14px !important; line-height: 1.55 !important; }
		[data-gr-ps="mnote"] { margin: 8px 0 0 !important; color: var(--gr-text-3) !important; font-size: 12.5px !important; }
		[data-gr-ps="mbtns"] { display: flex !important; flex-direction: row-reverse !important; justify-content: flex-start !important; gap: 8px; margin: 22px 0 0 !important; }
		[data-gr-ps="mcancel"] { height: 40px !important; margin: 0 !important; padding: 0 16px !important; border: 0 !important; border-radius: 10px !important; background: var(--gr-surface-3, #222227) !important; background-image: none !important; color: var(--gr-text) !important; font-family: var(--gr-font) !important; font-size: 14px !important; font-weight: 500 !important; letter-spacing: 0 !important; text-transform: none !important; }
		[data-gr-ps="mcancel"]:hover { background: color-mix(in srgb, var(--gr-text) 10%, var(--gr-surface-3, #222227)) !important; }
		[data-gr-ps="mbuy"] { margin: 0 !important; border-radius: 10px !important; overflow: hidden; box-shadow: none !important; }
		[data-gr-ps="mbuy"] > div { display: flex; align-items: center; height: 40px; box-sizing: border-box; padding: 0 18px !important; background: var(--gr-accent) !important; background-image: none !important; color: var(--gr-bg) !important; font-family: var(--gr-font) !important; font-size: 14px !important; font-weight: 700 !important; transition: filter var(--gr-fast) var(--gr-ease); }
		[data-gr-ps="mbuy"]:hover > div { filter: brightness(1.08); }
		[data-gr-ps="mbuy"] div { color: var(--gr-bg) !important; font-size: 14px !important; letter-spacing: 0 !important; }
	`;

	const leafText = (root, re) => [...root.querySelectorAll('*')].find((e) => e.children.length === 0 && re.test(e.textContent.trim()));
	// Graphite's web recolor (web-recolor.js) pins colors inline with !important;
	// on the parts styled here, drop those and tell it to leave them alone
	const own = (el) => {
		for (const e of [el, ...el.querySelectorAll('*')].slice(0, 300)) {
			if (e.style) for (const prop of [...e.style]) if (e.style.getPropertyPriority(prop) === 'important') e.style.removeProperty(prop);
			if (e.dataset) e.dataset.grRecolored = '1';
		}
	};
	const mark = (el, v, keepColors) => {
		if (!el || el.dataset.grPs === v) return;
		el.dataset.grPs = v;
		if (!keepColors) own(el);
	};
	// the same for what there is only one of
	const markOnly = (el, v) => {
		if (el) for (const e of document.querySelectorAll('[data-gr-ps="' + v + '"]')) if (e !== el) delete e.dataset.grPs;
		mark(el, v, true);
	};
	const inBanner = (e) => !!e.closest('[data-gr-ps="banner"], .gr-ps-hero, .gr-ps-cats');
	// (writing the same text again would wake the observer below, over and over)
	const say = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };

	let hero = null;
	let cats = null;
	let navBox = null;
	let narrow = false;

	const menu = (e) => e.querySelectorAll('a[href^="/points/shop"]').length > 5;
	const items = (e) => [...e.querySelectorAll('[role="button"].Panel')].some((c) => c.querySelector('img'));
	// the header an element stands in: all of its block that holds neither items nor
	// the menu. (Going by the height alone would take the whole page while the items
	// are still loading.)
	const header = (e, maxH) => {
		const block = e.closest('.padding-bottom-xlarge, .padding-bottom-medium');
		const own = block && !menu(block);
		let el = e;
		for (let p = e.parentElement; p && p !== document.body && el !== block && !menu(p) && !items(p) && (own || p.getBoundingClientRect().height < maxH); p = p.parentElement) el = p;
		return el === e || el.dataset.grPs === 'main' ? null : el;
	};
	// Steam's header and menu are hidden. Never the items: a mark from when the page
	// was still being built may sit on the box they came into.
	const heal = () => {
		for (const e of document.querySelectorAll('[data-gr-ps="banner"], [data-gr-ps="nav"]')) if (items(e)) delete e.dataset.grPs;
	};
	let subtitle = '';

	// "How points work": Steam's explanation stays, framed like the shop (compact
	// banner with the balance and a way back, the category chips)
	function howBanner() {
		const main = document.querySelector('[data-gr-ps="main"]');
		if (!main) return;
		if (!hero || !hero.isConnected) {
			hero = document.createElement('section');
			hero.className = 'gr-ps-hero';
			hero.innerHTML =
				'<div class="gr-ps-mosaic" aria-hidden="true"></div>' +
				'<div class="gr-ps-hero-text"><span class="gr-ps-kicker">' + T.kicker + '</span><h1></h1><p></p>' +
				'<div class="gr-ps-actions"><div class="gr-ps-balance"><b>–</b><span>' + T.points + '</span></div>' +
				'<a class="gr-ps-btn" data-gr-how href="/points/howitworks">' + T.how + '</a>' +
				'<a class="gr-ps-btn" data-gr-history href="/pointssummary/">' + T.history + '</a></div></div>';
			const col = [...main.children].find((c) => c.dataset.grPs !== 'nav') || main;
			col.prepend(hero);
		}
		hero.classList.toggle('gr-ps-compact', true);
		say(hero.querySelector('h1'), T.how);
		// here the second button leads back to the shop
		const how = hero.querySelector('[data-gr-how]');
		if (how) { say(how, T.shop); how.setAttribute('href', '/points/shop'); }
	}

	// Steam's header: the comic banner on the start page (it links to "how it
	// works"), a smaller "The Points Shop / <category>" header on category pages
	function banner() {
		const main = document.querySelector('[data-gr-ps="main"]') || document.body;
		const howBtn = hero && hero.querySelector('[data-gr-how]');
		if (howBtn) { say(howBtn, T.how); howBtn.setAttribute('href', '/points/howitworks'); }
		// (near the top: right below our own banner and chips once they are there)
		const top = [hero, cats].reduce((y, e) => (e && main.contains(e) ? Math.max(y, e.getBoundingClientRect().bottom) : y), main.getBoundingClientRect().top);
		const near = (e) => { const r = e.getBoundingClientRect(); return !r.height || r.top < top + 320; };
		const how = [...main.querySelectorAll('a[href*="howitworks"]')].find((a) => !inBanner(a) && !a.closest('[data-gr-ps="nav"]') && a.getBoundingClientRect().width > 0 && near(a));
		let old = null;
		subtitle = '';
		if (how) old = header(how, 400);
		else {
			const t = [...main.querySelectorAll('div, span, h1, h2')].find((e) => !e.children.length && !e.closest('.gr-ps-hero, .gr-ps-cats') && /^(der |the |la )?(punkteshop|points shop|tienda de puntos|boutique des points|(магазин )?предмет(ы|ов) за очки)$/i.test(e.textContent.trim()) && near(e));
			if (t) {
				old = header(t, 260);
				const next = old && [...old.querySelectorAll('div, span, h1, h2, h3')].find((e) => !e.children.length && e !== t && /\p{L}/u.test(e.textContent) && !BALANCE.test(e.textContent.trim()));
				// (in narrow windows the category is only in the menu)
				const open = cats && cats.querySelector('button.gr-on:not([data-home])');
				subtitle = next ? next.textContent.trim() : open ? open.textContent.trim() : '';
			}
		}
		if (old) mark(old, 'banner', true);
		if (!old && !(hero && hero.isConnected)) return;
		if (!hero || !hero.isConnected) {
			hero = document.createElement('section');
			hero.className = 'gr-ps-hero';
			hero.innerHTML =
				'<div class="gr-ps-mosaic" aria-hidden="true"></div>' +
				'<div class="gr-ps-hero-text"><span class="gr-ps-kicker">' + T.kicker + '</span><h1></h1><p>' + T.lead + '</p>' +
				'<div class="gr-ps-actions"><div class="gr-ps-balance"><b>–</b><span>' + T.points + '</span></div>' +
				'<a class="gr-ps-btn" data-gr-how href="/points/howitworks">' + T.how + '</a>' +
				'<a class="gr-ps-btn" data-gr-history href="/pointssummary/">' + T.history + '</a></div></div>';
			(old || main.firstElementChild).before(hero);
		} else if (old && old.previousElementSibling !== hero && old.previousElementSibling !== cats) old.before(hero);
		// start page: the full banner; a category: compact, its name as the title
		let path = location.pathname;
		while (path.endsWith('/')) path = path.slice(0, -1);
		const home = path === '/points' || path === '/points/shop';
		const compact = !home && !!subtitle;
		hero.classList.toggle('gr-ps-compact', compact);
		say(hero.querySelector('h1'), compact ? subtitle : T.title);
	}

	// the items on the page, for the banner mosaic (rebuilt per page)
	let mosaicFor = '';
	function mosaic() {
		if (!hero) return;
		const box = hero.querySelector('.gr-ps-mosaic');
		if (mosaicFor !== location.pathname) { mosaicFor = location.pathname; box.innerHTML = ''; }
		if (box.childElementCount >= 15) return;
		const seen = new Set();
		const srcs = [];
		for (const c of document.querySelectorAll('[data-gr-ps="card"]')) {
			const img = [...c.querySelectorAll('img')].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
			if (!img || !img.src || seen.has(img.src) || img.getBoundingClientRect().width < 60) continue;
			seen.add(img.src);
			srcs.push(img.src);
			if (srcs.length >= 15) break;
		}
		if (srcs.length < 6 || srcs.length <= box.childElementCount) return;
		const list = [];
		while (list.length < 15) list.push(...srcs);
		box.innerHTML = list.slice(0, 15).map((s) => '<span><img src="' + s.replace(/\x22/g, '&quot;') + '" alt="" loading="lazy"></span>').join('');
	}

	function nav() {
		// the balance label in the menu column (wording differs per language / build)
		const label = leafText(document, BALANCE);
		if (!label) { tabs(); return; }
		let box = label.closest('.Panel') || label.parentElement;
		const text = box.textContent.trim();
		while (box.parentElement && box.parentElement.textContent.trim() === text && box.parentElement.getBoundingClientRect().height < 120) box = box.parentElement;
		navBox = box;
		const value = [...box.querySelectorAll('*')].map((e) => (e.children.length === 0 ? e.textContent.trim() : '')).find((t) => /^[\d.,\s]+$/.test(t) && t.length > 0);
		if (hero && value) {
			const bal = hero.querySelector('.gr-ps-balance');
			say(bal.querySelector('b'), value);
			bal.classList.toggle('gr-known', true);
			const coin = box.querySelector('svg');
			if (coin && !bal.querySelector('svg')) bal.prepend(coin.cloneNode(true));
		}
		// the whole menu column (narrow), its row (layout) and the content next to it (main)
		let col = box;
		while (col.parentElement && col.parentElement.getBoundingClientRect().width < 320) col = col.parentElement;
		// (in narrow windows some pages have the balance, but no menu around it)
		if (!menu(col) || items(col)) { navBox = null; tabs(); return; }
		narrow = false;
		markOnly(col, 'nav');
		const row = col.parentElement;
		if (row) {
			markOnly(row, 'layout');
			const main = [...row.children].find((c) => c !== col && !inBanner(c) && c.getBoundingClientRect().width > 400);
			if (main) markOnly(main, 'main');
		}
		chips(col);
	}

	// narrow windows have no menu column: its links stand in a row on top of the
	// page, and the balance is not on it at all
	function tabs() {
		// (the element with the most of these links right inside it, and its wrapper)
		const rows = new Map();
		for (const a of document.querySelectorAll('#points_shop_root a[href^="/points/shop"]')) {
			if (!inBanner(a)) rows.set(a.parentElement, (rows.get(a.parentElement) || 0) + 1);
		}
		const best = [...rows].sort((x, y) => y[1] - x[1])[0];
		if (!best || best[1] < 6) return;
		let bar = best[0];
		while (bar.parentElement && bar.parentElement.childElementCount === 1) bar = bar.parentElement;
		const main = bar.parentElement;
		if (!main || main.id === 'points_shop_root') return;
		narrow = true;
		markOnly(bar, 'nav');
		markOnly(main, 'main');
		markOnly(main.parentElement, 'layout');
		chips(bar);
	}

	// the menu as chips: labels start a new group
	function chips(col) {
		const items = [];
		for (const e of col.querySelectorAll('a, div')) {
			if (navBox && navBox.contains(e)) continue;
			if (e.tagName === 'A') {
				const href = e.getAttribute('href') || '';
				// categories only; the utility links (history, awards, profile) are not chips
				if (/pointssummary/.test(href) && hero) hero.querySelector('a[data-gr-history]')?.setAttribute('href', href);
				if (!href.startsWith('/points/shop')) continue;
				items.push({ a: e, text: e.textContent.trim(), href });
			} else if (!e.children.length && !e.closest('a') && e.textContent.trim() && getComputedStyle(e).textTransform === 'uppercase') {
				items.push({ group: true });
			}
		}
		if (!items.some((i) => i.text) || !hero || !hero.isConnected) return;
		// (the groups too: narrow windows have others)
		const sig = items.map((i) => (i.group ? '' : i.href)).join('|');
		if (!cats || !cats.isConnected || cats.dataset.sig !== sig) {
			if (cats) cats.remove();
			cats = document.createElement('nav');
			cats.className = 'gr-ps-cats';
			cats.dataset.sig = sig;
			let html = '';
			let started = false;
			for (const it of items) {
				if (it.group) { if (started) html += '<i></i>'; continue; }
				if (!it.text) continue;
				started = true;
				html += '<button type="button" data-href="' + it.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"' + (/^\/points\/shop\/?$/.test(it.href) ? ' data-home' : '') + '>' + it.text.replace(/</g, '&lt;') + '</button>';
			}
			cats.innerHTML = html;
			cats.addEventListener('click', (ev) => {
				const b = ev.target.closest('button[data-href]');
				// (looked up now: Steam builds its menu anew when the window's width changes)
				const link = b && [...document.querySelectorAll('[data-gr-ps="nav"] a')].find((a) => a.getAttribute('href') === b.dataset.href);
				if (link) link.click();
			});
		}
		if (hero.nextElementSibling !== cats) hero.after(cats);
		categorySearch(col);
		// the open category
		const path = location.pathname.replace(/\/$/, '');
		let best = null;
		for (const b of cats.querySelectorAll('button[data-href]')) {
			const p = new URL(b.dataset.href, location.href).pathname.replace(/\/$/, '');
			if ((path === p || path.startsWith(p + '/')) && (!best || p.length > best.p.length)) best = { b, p };
		}
		for (const b of cats.querySelectorAll('button')) b.classList.toggle('gr-on', !!best && b === best.b);
	}

	// Some categories have a search in Steam's (hidden) menu column: a field
	// next to the chips types into it
	function categorySearch(col) {
		const steams = col.querySelector('input');
		let own = cats.querySelector('input');
		if (!steams) { if (own) own.remove(); return; }
		if (!own) {
			own = document.createElement('input');
			own.type = 'search';
			own.addEventListener('input', () => {
				const to = document.querySelector('[data-gr-ps="nav"] input');
				if (!to) return;
				// React only notices a value set through the native setter
				Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(to, own.value);
				to.dispatchEvent(new Event('input', { bubbles: true }));
			});
			cats.append(own);
		}
		if (own.placeholder !== steams.placeholder) { own.placeholder = steams.placeholder; own.value = steams.value; }
	}

	function rows() {
		for (const btn of document.querySelectorAll('a[href*="/points/shop/c/"] > button')) {
			if (inBanner(btn)) continue;
			mark(btn, 'pill');
			// next to it the title and a line, in an order that depends on the width
			const wrap = btn.parentElement.parentElement;
			for (const c of wrap && wrap.parentElement ? wrap.parentElement.children : []) {
				if (c.children.length) continue;
				if (!c.textContent.trim()) mark(c, 'rowline');
				else if (parseFloat(getComputedStyle(c).fontSize) < 24) mark(c, 'rowtitle');
			}
		}
		// narrow windows also have titles without a line, in capitals
		for (const t of narrow ? document.querySelectorAll('[data-gr-ps="main"] :is(.padding-bottom-xlarge, .padding-bottom-medium) div:not([data-gr-ps])') : []) {
			if (t.children.length || !t.textContent.trim() || inBanner(t) || t.closest('[data-gr-ps="card"]')) continue;
			const cs = getComputedStyle(t);
			if (cs.textTransform === 'uppercase' && parseFloat(cs.letterSpacing) > 1 && +cs.fontWeight >= 600) mark(t, 'rowtitle');
		}
	}

	// featured sections: a large title (Steam sets ~29px) over an artwork background
	function features() {
		const main = document.querySelector('[data-gr-ps="main"]') || document.body;
		for (const t of main.querySelectorAll('div')) {
			if (t.children.length || t.dataset.grPs || inBanner(t)) continue;
			if (!t.textContent.trim() || parseFloat(getComputedStyle(t).fontSize) < 24) continue;
			mark(t, 'featuretitle');
			let sec = t;
			for (let i = 0; i < 8 && sec.parentElement && sec.parentElement !== main; i++) {
				sec = sec.parentElement;
				const h = sec.getBoundingClientRect().height;
				if (h > 300 && h < 900) break;
			}
			const h = sec.getBoundingClientRect().height;
			if (h > 300 && h < 900) mark(sec, 'feature', true);
			const btn = t.parentElement && t.parentElement.parentElement && t.parentElement.parentElement.querySelector('button');
			if (btn) mark(btn, 'pill');
		}
	}

	// the dialog that opens on an item: Steam's modal frame, hashed parts inside
	function modal() {
		for (const box of document.querySelectorAll('.ModalPosition_Content')) {
			const lab = [...box.querySelectorAll('div, span')].find((e) => !e.children.length && BALANCE.test(e.textContent.trim()));
			if (!lab) continue;
			box.classList.toggle('gr-ps-modal', true);
			const card = [...box.querySelectorAll('.Panel')].find((e) => getComputedStyle(e).backgroundImage !== 'none' && e.getBoundingClientRect().width > 400);
			if (card) mark(card, 'mcard');
			// the balance block: the label, its value, the coin next to them
			let bal = lab.parentElement;
			if (bal && bal.parentElement && bal.parentElement.querySelector('svg')) bal = bal.parentElement;
			mark(bal, 'mbal');
			const divs = [...box.querySelectorAll('div')];
			const title = divs.find((e) => getComputedStyle(e).textTransform === 'uppercase' && parseFloat(getComputedStyle(e).fontSize) >= 20);
			if (title) {
				mark(title, 'mtitle');
				const type = title.nextElementSibling;
				if (type && !type.querySelector('img')) mark(type, 'mtype');
				const game = type && type.nextElementSibling;
				if (game) mark(game, 'mgame');
			}
			// the rest hangs off the button row: [buy] [cancel] at the bottom of the body
			const cancel = [...box.querySelectorAll('button')].find((b) => /^(abbrechen|cancel|cancelar|annuler|отмена)$/i.test(b.textContent.trim()));
			if (!cancel) continue;
			mark(cancel, 'mcancel');
			const row = cancel.parentElement;
			mark(row, 'mbtns');
			const buy = [...row.children].find((c) => c !== cancel && /[0-9]/.test(c.textContent));
			if (buy) mark(buy, 'mbuy');
			// description and refund note sit right above the buttons
			const text = row.previousElementSibling;
			if (text && text.children.length <= 3 && !text.querySelector('img, iframe')) {
				if (text.children[0]) mark(text.children[0], 'mdesc');
				if (text.children[1]) mark(text.children[1], 'mnote');
				mark(text, 'mtext');
			}
			// between head and text: preview, "open preview" link, bundle contents
			const body = row.parentElement;
			for (const part of body.children) {
				if (part === row || part === text) continue;
				const kids = [...part.children];
				if (part.querySelector('iframe, video') || (part === body.firstElementChild && part.getBoundingClientRect().height > 120)) mark(part, 'mprev');
				else if (kids.length === 1 && kids[0].tagName === 'A') mark(part, 'mlink');
				else if (kids.length > 1 && kids.every((k) => k.querySelector('img'))) {
					mark(part, 'mlist');
					kids.forEach((k, i) => mark(k, i ? 'mitem' : 'mhead'));
				}
			}
		}
	}

	function cards() {
		for (const c of document.querySelectorAll('[role="button"].Panel')) {
			if (c.dataset.grPs === 'card' || inBanner(c)) continue;
			const r = c.getBoundingClientRect();
			if (r.width < 100 || r.width > 320 || !c.querySelector('img')) continue;
			const price = leafText(c, /^\d{1,3}([.,\s]\d{3})*$/);
			if (!price) continue;
			mark(c, 'card');
			mark(price, 'price');
			const info = c.lastElementChild;
			if (info && info.contains(price)) mark(info, 'cardinfo');
			const name = [...c.querySelectorAll('div')].find((e) => e.children.length === 0 && e.textContent.trim() && e !== price && !/^\d/.test(e.textContent.trim()));
			if (name) mark(name, 'cardname');
		}
	}

	// the width Steam gives its sections, for the banner and the chips
	function widths() {
		if (!hero || !hero.parentElement) return;
		const col = hero.parentElement;
		// Steam's wrappers are full width, the sections inside them narrower: measure
		// the featured sections and the blocks around row titles
		const full = col.getBoundingClientRect().width;
		const ws = [];
		for (const f of col.querySelectorAll('[data-gr-ps="feature"]')) ws.push(f.getBoundingClientRect().width);
		for (const t of col.querySelectorAll('[data-gr-ps="rowtitle"]')) {
			for (let e = t.parentElement; e && e !== col; e = e.parentElement) {
				const w = e.getBoundingClientRect().width;
				if (w > 600) { ws.push(w); break; }
			}
		}
		const fit = ws.filter((w) => w > 600 && w < full - 40);
		col.style.setProperty('--gr-ps-w', fit.length ? Math.round(Math.max(...fit)) + 'px' : '100%');
	}

	let queued = false;
	// only the shop itself (/points/shop...): other points pages (how it works,
	// profile) keep Steam's layout; a client-side switch there hides ours
	const run = () => {
		queued = false;
		const shop = location.pathname.startsWith('/points/shop');
		const how = location.pathname.startsWith('/points/howitworks');
		document.documentElement.classList.toggle('gr-ps-off', !shop && !how);
		if (!shop && !how) return;
		for (const step of shop ? [heal, nav, banner, nav, rows, features, cards, mosaic, widths, modal] : [nav, howBanner, nav, widths]) {
			try { step(); } catch (e) { /* this part is still being built */ }
		}
	};
	const start = () => {
		const st = document.createElement('style');
		st.id = 'gr-ps-css';
		st.textContent = css;
		document.head.append(st);
		run();
		new MutationObserver(() => {
			if (queued) return;
			queued = true;
			setTimeout(run, 150);
		}).observe(document.body, { childList: true, subtree: true });
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
	else start();
})();
