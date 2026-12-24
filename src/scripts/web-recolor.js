/*
 * Graphite web recolor.
 *
 * Valve's newer React pages on store.steampowered.com / steamcommunity.com
 * (wishlist, calendar, news hub, charts, ...) hardcode their blue-grey
 * palette in CSS behind hashed class names that change with every deploy.
 * Instead of chasing those classes, this script looks at the *computed*
 * colors and swaps Valve's characteristic dark blue-greys for Graphite's
 * neutral surfaces (and Valve's bright blues for the accent).
 *
 * - Only touches colors that are clearly "Valve blue": a blue tint on a dark
 *   surface, or Steam's link/button blues. Images, game art, rarity colors,
 *   greens, reds and the Graphite colors themselves are left alone.
 * - Runs once on load and then only on newly added DOM subtrees, batched
 *   into idle time.
 * - Fully local; no network access.
 * - Also tags the parts of a few redesigned React pages (wishlist) with
 *   stable gr-* classes for the theme CSS; see "Structure hooks".
 */
(() => {
	if (window.__graphiteRecolor) return;
	window.__graphiteRecolor = true;

	// What a page holds, as a class on <html>. (Not body:has(#...) in the CSS: one such
	// rule makes Chromium look through the whole page again whenever anything on it
	// moves, and Valve's banners move in every frame.)
	const HOLDS = { 'gr-has-history': '.rewards_token_summary', 'gr-has-help': '#help_home_block, #wizard_contents', 'gr-has-ct': '#CommunityTemplate' };
	const holds = () => { for (const c in HOLDS) document.documentElement.classList.toggle(c, !!document.querySelector(HOLDS[c])); };

	const DONE = 'grRecolored';
	const applied = new WeakMap(); // element -> properties we set

	const parse = s => {
		const m = s && s.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/);
		return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
	};
	const lum = c => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;

	// "Valve blue-grey": dark-ish, blue clearly above red, not a saturated hue
	const isSurfaceBlue = c => c.b > 20 && c.b - c.r >= 10 && c.b >= c.g && lum(c) < 0.42 && c.b - c.r < 90;
	// bright Steam blues used for links / primary buttons / highlights
	const isBrightBlue = c => c.b > 180 && c.b - c.r > 90 && lum(c) > 0.3;

	const surface = l => (l < 0.075 ? '--gr-bg' : l < 0.115 ? '--gr-surface' : l < 0.17 ? '--gr-surface-2' : '--gr-surface-3');
	const alpha = (v, a) => (a >= 0.99 ? `var(${v})` : `color-mix(in srgb, var(${v}) ${Math.round(a * 100)}%, transparent)`);

	// legacy store markup that web-app.css restyles completely: never paint
	// surfaces or accent buttons there, only fix link text colors
	const OWN = [
		'.game_page_background_ctn', '.game_background_lighten', '.queue_actions_ctn',
		'.game_purchase_action', '#category_block', '.details_block',
		'.recommendation_noinfo', '#shareEmbedRow', '.sysreq_tabs', '.game_area_play_stats',
		'.game_area_already_owned', '.game_area_purchase_not_refundable',
		'.steam_curators_block .block_header',
		// search page: filter column and result rows (web-search.css)
		'#additional_search_options', '#search_resultsRows', '.searchbar'
	].join(',');

	function recolor(el) {
		if (el.dataset && el.dataset[DONE]) return;
		const cs = getComputedStyle(el);
		const set = [];
		if (el.closest && el.closest(OWN)) {
			textColor(el, cs, set);
			for (const [p, v] of set) el.style.setProperty(p, v, 'important');
			if (set.length) applied.set(el, set.map(([p]) => p));
			if (el.dataset) el.dataset[DONE] = '1';
			return;
		}
		// parts restyled by Graphite's own CSS (see hooks below): leave their
		// surfaces alone, only fix text colors
		const hooked = !!(el.closest && el.closest('[data-gr-hook]'));
		if (hooked) {
			// bright Steam-blue buttons still become accent buttons
			const hb = parse(cs.backgroundColor);
			if (hb && hb.a > 0.05 && isBrightBlue(hb)) set.push(['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-bg)']);
			const himg = cs.backgroundImage;
			if (himg && himg.includes('gradient') && !himg.includes('url(') && [...himg.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).some(c => c && isBrightBlue(c))) {
				set.push(['background-image', 'none'], ['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-bg)']);
			}
			textColor(el, cs, set);
			for (const [p, v] of set) el.style.setProperty(p, v, 'important');
			if (set.length) applied.set(el, set.map(([p]) => p));
			if (el.dataset) el.dataset[DONE] = '1';
			return;
		}

		const bg = parse(cs.backgroundColor);
		if (bg && bg.a > 0.05) {
			if (isSurfaceBlue(bg)) set.push(['background-color', alpha(surface(lum(bg)), bg.a)]);
			else if (isBrightBlue(bg)) set.push(...brightFill(el));
		}

		const img = cs.backgroundImage;
		if (img && img !== 'none' && !img.includes('url(') && img.includes('gradient')) {
			const stops = [...img.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).filter(Boolean);
			const blue = stops.filter(c => c.a > 0.05 && (isSurfaceBlue(c) || isBrightBlue(c)));
			if (blue.length && blue.length >= stops.filter(c => c.a > 0.05).length / 2) {
				set.push(['background-image', 'none']);
				const opaque = stops.filter(c => c.a > 0.5);
				if (opaque.length) {
					const avg = opaque.reduce((s, c) => s + lum(c), 0) / opaque.length;
					if (opaque.some(isBrightBlue)) set.push(...brightFill(el));
					else set.push(['background-color', `var(${surface(avg)})`]);
				}
			}
		}

		for (const side of ['top', 'right', 'bottom', 'left']) {
			if (cs[`border-${side}-style`] === 'none' || cs[`border-${side}-width`] === '0px') continue;
			const c = parse(cs[`border-${side}-color`]);
			if (c && c.a > 0.05 && (isSurfaceBlue(c) || isBrightBlue(c) || isGreyBlueText(c) || isPaleBlue(c))) set.push([`border-${side}-color`, 'var(--gr-border)']);
		}

		textColor(el, cs, set);

		for (const [p, v] of set) el.style.setProperty(p, v, 'important');
		if (set.length) applied.set(el, set.map(([p]) => p));
		if (el.dataset) el.dataset[DONE] = '1';
	}

	// a bright Steam blue fill: buttons and badges become the accent; a large
	// area (a highlighted chart range, a panel) only an accent tint, its text
	// stays as it is
	function brightFill(el) {
		const r = el.getBoundingClientRect();
		if (r.width > 220 && r.height > 100) return [['background-color', 'color-mix(in srgb, var(--gr-accent) 14%, var(--gr-surface-2))']];
		return [['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-bg)']];
	}

	// the review chart's zoom connector: a large SVG polygon in Valve blue-grey,
	// tinted like the zoomed range it leads to (icons are left alone)
	function svgFill(el) {
		if (el.dataset[DONE]) return;
		el.dataset[DONE] = '1';
		const c = parse(getComputedStyle(el).fill);
		if (!c || c.a < 0.05 || !isSurfaceBlue(c)) return;
		const r = el.getBoundingClientRect();
		if (r.width > 16 && r.height > 60) el.style.setProperty('fill', 'color-mix(in srgb, var(--gr-accent) 14%, var(--gr-surface-2))', 'important');
	}

	// light-blue link / label text -> accent (only leaf-ish text elements);
	// Valve's grey-blue body text (#c6d4df, #8091a2 ...) -> Graphite's text greys
	function textColor(el, cs, set) {
		if (set.some(([p]) => p === 'color') || el.childElementCount > 1) return;
		const t = parse(cs.color);
		if (!t || t.a < 0.3) return;
		// (paragraphs in Valve's light blue, like guide descriptions, read as
		// body text, not as links)
		if (t.b > 170 && t.b - t.r > 60 && lum(t) > 0.35) { set.push(['color', el.textContent.trim().length > 80 ? 'var(--gr-text-2)' : 'var(--gr-accent)']); return; }
		if (isGreyBlueText(t)) {
			const l = lum(t);
			set.push(['color', `var(${l > 0.86 ? '--gr-text' : l > 0.6 ? '--gr-text-2' : '--gr-text-3'})`]);
		}
	}
	// a light, clearly blue line color (#86b5d9 around Valve's review panels)
	const isPaleBlue = c => c.b > 170 && c.b - c.r > 40 && c.b >= c.g && lum(c) > 0.4;
	// a grey with a clear blue cast, as Valve's text colors have; saturated
	// blues (links, rarity) and other hues are left to the rules above
	const isGreyBlueText = c => {
		const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
		return c.b === mx && c.b - c.r >= 12 && (mx - mn) / mx < 0.32 && lum(c) > 0.3;
	};

	/*
	 * Structure hooks. Some React pages are worth a real redesign, but their
	 * class names are hashed and change with every store deploy. So the
	 * parts are found by structure (links, inputs, buttons) and tagged with
	 * stable gr-* classes that the theme CSS styles (web-wishlist.css).
	 */
	const unrecolor = root => {
		for (const el of [root, ...root.querySelectorAll('*')]) {
			const props = applied.get(el);
			if (props) { props.forEach(p => el.style.removeProperty(p)); applied.delete(el); }
			if (el.dataset) delete el.dataset[DONE];
		}
	};
	const hook = (el, cls) => {
		if (!el || el.classList.contains(cls)) return;
		el.classList.add(cls);
		if (!el.closest('[data-gr-hook]')) { el.dataset.grHook = ''; unrecolor(el); }
	};
	const leaves = root => [...root.querySelectorAll('*')].filter(e => !e.children.length && !(e instanceof SVGElement));

	const ROLES = ['gr-wl-rank', 'gr-wl-name', 'gr-wl-buy', 'gr-wl-added', 'gr-wl-cats', 'gr-wl-info'];
	function hookWishlist() {
		if (!/^\/wishlist\//.test(location.pathname)) return;
		document.documentElement.classList.add('gr-wishlist');

		// page header and toolbar
		const search = [...document.querySelectorAll('input[placeholder]')]
			.find(i => i.type === 'text' && !i.closest('form') && i.getBoundingClientRect().width > 300); // (the store search is a form)
		if (search) {
			const bar = search.parentElement;
			hook(bar, 'gr-wl-toolbar');
			const count = bar.nextElementSibling;
			if (count && !count.querySelector('a, input')) hook(count, 'gr-wl-count');
			const head = bar.previousElementSibling;
			if (head && head.querySelector('h2')) {
				hook(head, 'gr-wl-head');
				// Valve writes the heading in capitals; the page title has the
				// same words in normal case, so CSS shows that instead (the
				// React-owned text node itself stays untouched)
				const h2 = head.querySelector('h2');
				const title = document.title.replace(/\s*::.*$/, '').trim();
				if (title && h2.textContent.trim().toUpperCase() === title.toUpperCase()) h2.dataset.grTitle = title;
			}
		}

		// one card per wishlist entry: the capsule link (with image) sits
		// directly in the card, next to title, details, price and "added"
		for (const cap of document.querySelectorAll('a[href*="/app/"]')) {
			if (!cap.querySelector('img')) continue;
			const row = cap.parentElement;
			// (re-run on every pass: React fills cards in over several renders)
			if (!row || row.getBoundingClientRect().width < 600) continue;
			hook(row, 'gr-wl-row');
			if (!cap.classList.contains('gr-wl-cap')) cap.classList.add('gr-wl-cap');
			// work out each part's role first, then only touch classes that
			// actually change (re-adding them would restart CSS transitions)
			const role = new Map();
			const rest = [];
			for (const c of row.children) {
				if (c === cap || c.tagName === 'DIALOG') continue;
				const app = c.querySelector('a[href*="/app/"]');
				const btn = c.querySelector('button');
				if (c.querySelector('input') && !app) role.set(c, 'gr-wl-rank');
				else if (app && !btn) role.set(c, 'gr-wl-name');
				else if (app && btn) role.set(c, 'gr-wl-buy');
				else rest.push(c);
			}
			// remaining: "added on / remove" (top right), categories, details
			const rr = row.getBoundingClientRect();
			const added = rest.find(c => { const r = c.getBoundingClientRect(); return r.top - rr.top < 30 && rr.right - r.right < 40; });
			if (added) role.set(added, 'gr-wl-added');
			// details = the block with the tag buttons (or, without tags, the
			// one with the most text); categories = the top block with one button
			const others = rest.filter(c => c !== added && c.textContent.trim());
			const score = c => c.querySelectorAll('button').length * 100 + c.textContent.length;
			const info = others.slice().sort((x, y) => score(y) - score(x))[0];
			if (info) role.set(info, 'gr-wl-info');
			const cats = others.filter(c => c !== info && c.querySelectorAll('button').length === 1)
				.sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top)[0];
			if (cats) role.set(cats, 'gr-wl-cats');
			for (const c of row.children) {
				if (c === cap) continue;
				const want = role.get(c);
				for (const k of ROLES) if (k !== want && c.classList.contains(k)) c.classList.remove(k);
				if (want && !c.classList.contains(want)) c.classList.add(want);
			}
			for (const l of leaves(row)) if (/:\s*$/.test(l.textContent) && !l.classList.contains('gr-wl-label')) l.classList.add('gr-wl-label');
			if (info) info.querySelectorAll('button:not(.gr-wl-tag)').forEach(t => t.classList.add('gr-wl-tag'));
			const buy = row.querySelector('.gr-wl-buy');
			if (buy) buy.querySelectorAll('button:not(.gr-wl-cart)').forEach(t => t.classList.add('gr-wl-cart'));
		}
	}

	// (adding a class that is there already would wake the observer below, over and over)
	const addCls = (el, c) => { if (el && !el.classList.contains(c)) el.classList.add(c); };

	// shopping cart (store.steampowered.com/cart): React with hashed class
	// names, so the parts are found by their links, roles and layout and get
	// gr-cart-* classes (web-cart.css)
	const MONEY = /\d\s?[€$£¥₽₩₹]|[€$£¥₽₩₹]\s?\d|\d[.,]\d\d\s?[A-Z]{3}\b/;
	const fs = el => parseFloat(getComputedStyle(el).fontSize);
	function hookCart() {
		if (location.hostname !== 'store.steampowered.com' || !/^\/cart(\/|$)/.test(location.pathname)) return;
		addCls(document.documentElement, 'gr-cart');
		const page = document.querySelector('#StoreTemplate section');
		if (!page) return;
		hook(page, 'gr-cart-page');
		// Valve's picture layer behind the content
		for (const w of page.children) {
			for (const d of [w, ...w.children]) {
				const cs = getComputedStyle(d);
				if (cs.position === 'absolute' && cs.backgroundImage !== 'none') addCls(d, 'gr-cart-backdrop');
			}
		}
		// Valve's yellow notice bar ("items have changed in price since ...")
		for (const d of page.querySelectorAll('div:not(.gr-cart-note)')) {
			const c = parse(getComputedStyle(d).backgroundColor);
			if (c && c.a > 0.5 && c.r > 220 && c.g > 160 && c.b < 110 && d.textContent.trim()) addCls(d, 'gr-cart-note');
		}
		// breadcrumb ("Home > Your Shopping Cart") and the page title under it
		const home = [...page.querySelectorAll('a[href="https://store.steampowered.com/"]:not([data-accent-color])')].find(a => fs(a) < 14);
		if (home && home.parentElement) {
			addCls(home.parentElement, 'gr-cart-crumbs');
			const title = home.parentElement.nextElementSibling;
			if (title && fs(title) >= 18) addCls(title, 'gr-cart-title');
		}
		// two columns: items + actions + recommendations | total + info
		// (Valve also renders a hidden copy of the right column for narrow
		// windows, so the columns are found from the visible links)
		const pay = [...page.querySelectorAll('a[href*="checkout.steampowered.com/checkout"]')];
		pay.forEach(a => addCls(a, 'gr-cart-pay'));
		page.querySelectorAll('a[data-accent-color]').forEach(a => addCls(a, 'gr-cart-btn'));
		const shown = pay.filter(a => a.getBoundingClientRect().width > 0);
		let main = null;
		if (shown.length > 1) {
			let cols = shown[0].parentElement;
			while (cols && !cols.contains(shown[shown.length - 1])) cols = cols.parentElement;
			if (cols && cols.children.length >= 2) {
				addCls(cols, 'gr-cart-cols');
				main = [...cols.children].find(c => c.contains(shown[0]));
				addCls(main, 'gr-cart-main');
				addCls([...cols.children].find(c => c.contains(shown[shown.length - 1])), 'gr-cart-side');
			}
		}
		const scope = main || page;
		// one card per item: capsule, name, platforms, price, "for my account", add / remove
		for (const card of scope.querySelectorAll('[role="button"]')) {
			if (card.querySelector('[role="combobox"]') && card.querySelector('a img')) hookCartItem(card);
		}
		// the summary panels (the visible one and the narrow-window copy) sit
		// above the license note and "Follow the creators"; the link without
		// a price around it is the button under the items
		for (const a of pay) {
			let p = a.parentElement;
			while (p && p !== page && !leaves(p).some(l => MONEY.test(l.textContent))) p = p.parentElement;
			if (!p || p === page) continue;
			if (p.querySelector('[role="combobox"]')) {
				if (!main || !main.contains(a)) continue;
				let row = a;
				while (row.parentElement && row.parentElement !== main) row = row.parentElement;
				addCls(row, 'gr-cart-actions');
				row.querySelectorAll('span[role="button"]').forEach(s => addCls(s, 'gr-cart-clear'));
				continue;
			}
			addCls(p, 'gr-cart-total');
			leaves(p).filter(l => MONEY.test(l.textContent)).forEach(l => addCls(l, 'gr-cart-sum'));
			for (const part of p.parentElement.children) {
				if (part === p) continue;
				if (part.querySelector('a[href*="subscriber_agreement"]')) addCls(part, 'gr-cart-license');
				else if (part.querySelector('img') && part.children.length >= 3) {
					addCls(part, 'gr-cart-creators');
					const list = part.lastElementChild;
					[...list.children].forEach(r => addCls(r, 'gr-cart-creator'));
					for (const d of list.querySelectorAll('div')) {
						const cs = getComputedStyle(d);
						if (cs.position === 'absolute' && cs.backgroundImage !== 'none') addCls(d, 'gr-cart-crbg');
					}
					list.querySelectorAll('[role="button"]').forEach(b => addCls(b, 'gr-cart-follow'));
				}
			}
		}
		// "Recommendations for you"
		if (main) {
			for (const c of main.children) {
				if (!c.querySelector('.CapsuleBottomBar, .CapsuleImageCtn') || !c.firstElementChild) continue;
				addCls(c, 'gr-cart-recs');
				addCls(c.firstElementChild, 'gr-cart-label');
				const grid = c.firstElementChild.nextElementSibling;
				if (grid) { addCls(grid, 'gr-cart-recgrid'); [...grid.children].forEach(it => addCls(it, 'gr-cart-rec')); }
			}
			hookHoverCards('.gr-cart-recs .WishlistButtonText');
		}
	}

	// item card (cart page and "Added to your cart!" popup)
	function hookCartItem(card) {
		addCls(card, 'gr-cart-item');
		const img = card.querySelector('a img');
		if (img) addCls(img.closest('a'), 'gr-cart-cap');
		const name = [...card.querySelectorAll('div')].find(d => !d.children.length && d.textContent.trim() && fs(d) >= 15);
		addCls(name, 'gr-cart-name');
		const acts = card.querySelectorAll('[role="button"]');
		acts.forEach(b => addCls(b, 'gr-cart-act'));
		if (acts.length && acts[0].parentElement) addCls(acts[0].parentElement, 'gr-cart-acts');
		// prices: the larger one is what you pay, a smaller one the old price
		const money = leaves(card).filter(l => MONEY.test(l.textContent));
		const big = Math.max(...money.map(fs));
		money.forEach(l => addCls(l, fs(l) < big ? 'gr-cart-was' : 'gr-cart-amount'));
	}

	// "Added to your cart!" popup (store pages): a <dialog> with a title row,
	// the item card and two buttons (web-cart.css)
	function hookAddCart() {
		if (location.hostname !== 'store.steampowered.com') return;
		for (const dlg of document.querySelectorAll('dialog[open]')) {
			const go = dlg.querySelector('a[href*="/cart/"]');
			if (!go || !dlg.querySelector('[role="combobox"]')) continue;
			hook(dlg, 'gr-addcart');
			const panel = [...dlg.children].find(c => getComputedStyle(c).backgroundColor !== 'rgba(0, 0, 0, 0)');
			addCls(panel, 'gr-addcart-panel');
			const close = [...dlg.querySelectorAll('button')].find(b => b.querySelector('svg') && !b.textContent.trim());
			if (close) {
				addCls(close, 'gr-addcart-close');
				addCls(close.parentElement, 'gr-addcart-head');
				const title = [...close.parentElement.children].find(c => c !== close && c.textContent.trim());
				addCls(title, 'gr-addcart-title');
			}
			for (const card of dlg.querySelectorAll('[role="button"]')) {
				if (card.querySelector('[role="combobox"]') && card.querySelector('a img')) hookCartItem(card);
			}
			addCls(go, 'gr-addcart-go');
			addCls(go.parentElement, 'gr-addcart-foot');
			[...go.parentElement.children].forEach(b => { if (b !== go) addCls(b, 'gr-addcart-btn'); });
		}
	}

	// Specials (store.steampowered.com/specials): a sale page; web-specials.css
	// restyles it. Panels that carry Valve's artwork as a glow behind them
	// (sale events, creators, DLC) get gr-sp-panel; the artwork is set inline,
	// which keeps the lookup cheap on this long page.
	function hookSpecials() {
		if (location.hostname !== 'store.steampowered.com' || !/^\/specials/.test(location.pathname)) return;
		addCls(document.documentElement, 'gr-specials');
		for (const art of document.querySelectorAll('.SaleSectionCtn div[style*="url("]:not(.gr-sp-art)')) {
			if (art.getBoundingClientRect().width < 500) continue;
			const cs = getComputedStyle(art);
			if (cs.position !== 'absolute') continue;
			addCls(art, 'gr-sp-art');
			if (/blur\((\d{2,})/.test(cs.filter)) addCls(art, 'gr-sp-glow');
			let p = art.parentElement;
			while (p && !p.classList.contains('SaleSectionCtn')) {
				const pc = getComputedStyle(p);
				if (pc.position === 'relative' && (pc.backgroundColor !== 'rgba(0, 0, 0, 0)' || pc.backgroundImage !== 'none')) break;
				p = p.parentElement;
			}
			if (!p || p.classList.contains('SaleSectionCtn')) continue;
			addCls(p, 'gr-sp-panel');
			if (art.parentElement !== p) addCls(art.parentElement, 'gr-sp-clip');
		}
		// wide spotlight cards ("On Your Wishlist"): a blurred copy of the cover
		// sits behind the text
		for (const box of document.querySelectorAll('.SaleSectionCtn .StoreSaleWidgetOuterContainer')) {
			if (box.getBoundingClientRect().width < 900) continue;
			addCls(box.querySelector('.Focusable'), 'gr-sp-spot');
			for (const img of box.querySelectorAll('img:not(.gr-sp-blur)')) {
				if (getComputedStyle(img).filter.includes('blur(')) addCls(img, 'gr-sp-blur');
			}
		}
	}

	// game page media gallery (Valve's React carousel, hashed classes): the
	// stage, the thumbnail strip and its scroll bar get gr-gal-* classes
	// (web-app.css)
	function hookGallery() {
		const car = document.querySelector('.gamehighlight_desktopcarousel');
		if (!car) return;
		const cw = car.getBoundingClientRect().width;
		// stage: the clipped box the big video / screenshot sits in
		if (!car.querySelector('.gr-gal-stage')) {
			const stage = [...car.querySelectorAll('div')].find(d => {
				const r = d.getBoundingClientRect();
				if (Math.abs(r.width - cw) > 2 || r.height < 300) return false;
				const c = getComputedStyle(d);
				return c.position === 'relative' && c.overflow === 'hidden';
			});
			addCls(stage, 'gr-gal-stage');
		}
		// thumbnails: small pictures side by side in one row
		const thumbs = [...car.querySelectorAll('img')].filter(i => { const w = i.getBoundingClientRect().width; return w > 40 && w < 240; });
		if (!thumbs.length) return;
		const row = thumbs[0].parentElement.parentElement;
		addCls(row, 'gr-gal-strip');
		const items = [...row.children];
		items.forEach(t => addCls(t, 'gr-gal-thumb'));
		// the selected one carries one class more than the others
		const on = activeTab(items);
		items.forEach(t => t.classList.toggle('gr-on', t === on));
		// scroll bar under the row: [arrow] [track > handle] [arrow]
		const bar = [...row.parentElement.children].find(c => c !== row && c.children.length === 3 && c.children[1].children.length === 1);
		if (bar) {
			addCls(bar, 'gr-gal-scroll');
			addCls(bar.children[0], 'gr-gal-arrow');
			addCls(bar.children[2], 'gr-gal-arrow');
			addCls(bar.children[1], 'gr-gal-track');
			addCls(bar.children[1].firstElementChild, 'gr-gal-handle');
		}
	}

	// parts Graphite's CSS restyles completely, text colours included: no
	// recolor inside at all (it would set inline accent colours on light-blue
	// text, which no stylesheet can override)
	const ownTree = (el, cls) => {
		if (!el) return;
		hook(el, cls);
		for (const e of [el, ...el.querySelectorAll('*')]) if (e.dataset) e.dataset[DONE] = '1';
	};

	// "Give an Award" dialog (reviews): a Valve dialog with a grid of awards
	function hookAwardDialog() {
		for (const d of document.querySelectorAll('.ModalPosition .DialogContent')) {
			const grid = d.querySelector('.gr-award-grid') || [...d.querySelectorAll('div')].find(g => g.querySelectorAll(':scope > button img').length >= 6);
			if (!grid) continue;
			ownTree(d, 'gr-award');
			addCls(grid, 'gr-award-grid');
			const inner = d.querySelector('.DialogContent_InnerWidth');
			if (!inner) continue;
			addCls(inner.firstElementChild, 'gr-award-head');
			addCls(inner.lastElementChild, 'gr-award-foot');
			for (const k of inner.children) if (!k.children.length && k.getBoundingClientRect().height <= 2) addCls(k, 'gr-award-rule');
		}
	}

	// game page user reviews (React, hashed classes): on top of the cards /
	// heads / summaries hookAppPage finds by colour, the parts get gr-rv-*
	// classes by structure (web-app.css)
	const NEG = /not recommended|nicht empfohlen|non recommand|no recomendado|не рекоменд/i;
	function hookReviews() {
		const root = document.getElementById('app_reviews_hash');
		if (!root) return;
		// cards, found from their row of helpful buttons (Yes / No / Funny /
		// Award): that works for the one-column list and for the two-column
		// "Most helpful | Recently posted" layout, where sizes differ
		const rows = new Set();
		for (const b of root.querySelectorAll('button')) {
			const p = b.parentElement;
			if (p && !rows.has(p) && p.querySelectorAll(':scope > button').length >= 3) rows.add(p);
		}
		const found = [];
		for (const row of rows) {
			const helpful = row.parentElement;
			const content = helpful && helpful.parentElement;
			const body = content && content.parentElement;
			const card = body && body.parentElement;
			if (card && card !== root && root.contains(card)) found.push({ card, body, content, helpful });
		}
		if (!found.length) return;
		const h2 = root.querySelector('h2');
		if (h2) addCls(h2.parentElement, 'gr-rv-top');
		// summary: [rule] [main score] [two side rows] [rule]
		const main = root.querySelector('.gr-rv-sum');
		if (main) {
			addCls(main, 'gr-rv-main');
			const row = main.parentElement;
			addCls(row, 'gr-rv-summary');
			for (const k of row.children) if (!k.children.length && k.getBoundingClientRect().height <= 2) addCls(k, 'gr-rv-rule');
		}
		// filter chips ("Your Languages x") and the "Showing ..." line under the bar
		const bar = root.querySelector('.gr-rv-bar');
		if (bar && bar.nextElementSibling) {
			addCls(bar.nextElementSibling, 'gr-rv-filters');
			bar.nextElementSibling.querySelectorAll('button').forEach(b => addCls(b, 'gr-rv-chip'));
			addCls(bar.nextElementSibling.nextElementSibling, 'gr-rv-count');
		}
		for (const { card, body, content, helpful } of found) {
			hook(card, 'gr-rv-card');
			// "Recently posted" cards: the author column is hidden (or missing),
			// the name sits in the head
			const first = card.firstElementChild;
			const compact = first === body || (first.classList.contains('gr-rv-author') ? first.dataset.grHidden === '1' : getComputedStyle(first).display === 'none');
			if (compact && first !== body) first.dataset.grHidden = '1';
			card.classList.toggle('gr-rv-compact', compact);
			if (!compact) addCls(card.firstElementChild, 'gr-rv-author');
			addCls(body, 'gr-rv-body');
			// head: verdict icon, "Recommended" (or the name), hours
			const head = body.querySelector(':scope > a > div');
			if (head) {
				addCls(head, 'gr-rv-head');
				const verdict = head.firstElementChild;
				addCls(verdict, 'gr-rv-verdict');
				// not recommended: the text says so, or (compact cards, no text)
				// Valve's verdict icon is red instead of blue
				const vc = verdict && parse(getComputedStyle(verdict).backgroundColor);
				const red = !!vc && !verdict.classList.contains('gr-rv-verdict-seen') && vc.r > vc.b + 20;
				if (verdict) {
					if (red) verdict.dataset.grNeg = '1';
					addCls(verdict, 'gr-rv-verdict-seen');
				}
				card.classList.toggle('gr-rv-neg', NEG.test(head.textContent) || (verdict && verdict.dataset.grNeg === '1'));
			}
			addCls(content, 'gr-rv-content');
			const parts = [...content.children];
			addCls(parts[0], 'gr-rv-posted');
			addCls(parts[1], 'gr-rv-text');
			addCls(helpful, 'gr-rv-helpful');
			const last = parts[parts.length - 1];
			if (last && last !== helpful && !last.querySelector('button')) addCls(last, 'gr-rv-found');
			// "Reviewer's PC Specs" (a blue block between the text and the divider)
			for (const p of parts.slice(2)) {
				if (p === helpful || p.tagName === 'HR' || p.querySelector('button') || p.classList.contains('gr-rv-found')) continue;
				if (p.classList.contains('gr-rv-specs') || getComputedStyle(p).backgroundColor !== 'rgba(0, 0, 0, 0)') ownTree(p, 'gr-rv-specs');
			}
		}
		// lists ("Most helpful", "Recently posted"): the first box around a card
		// that holds more than one; its heading sits right before it
		for (const { card } of found) {
			let list = card;
			while (list && list !== root && list.querySelectorAll('.gr-rv-card').length < 2) list = list.parentElement;
			if (!list || list === root) continue;
			addCls(list.previousElementSibling, 'gr-rv-heading');
			const more = list.parentElement && list.parentElement.nextElementSibling;
			if (more && more.tagName === 'A') addCls(more, 'gr-rv-more');
		}
		// a list with a single card ("Recently posted" early on): its heading has
		// the same class as the other list's heading
		const hd = root.querySelector('.gr-rv-heading');
		const hk = hd && [...hd.classList].find(c => !c.startsWith('gr-'));
		if (hk) root.querySelectorAll('.' + CSS.escape(hk)).forEach(e => addCls(e, 'gr-rv-heading'));
	}

	// Steam Charts (store.steampowered.com/charts): a React app with hashed
	// classes inside .SteamChartsShell; its menu, cards, rank rows and banners
	// get gr-ch-* classes (web-charts.css)
	function hookCharts() {
		const shell = document.querySelector('.SteamChartsShell');
		if (!shell) return;
		addCls(document.documentElement, 'gr-charts');
		// the menu column: the box around the first chart link that is taller
		// than the page header
		// (it sits next to the shell, not inside it)
		const scope = shell.parentElement || shell;
		const first = [...scope.querySelectorAll('a[href*="/charts"]')].find(a => a.querySelector('svg') && !shell.contains(a));
		let nav = first;
		while (nav && nav !== scope && nav.getBoundingClientRect().height < 400) nav = nav.parentElement;
		if (nav && nav !== scope) {
			hook(nav, 'gr-ch-nav');
			const links = [...nav.querySelectorAll('a')];
			links.forEach(a => addCls(a, 'gr-ch-navlink'));
			const on = activeTab(links);
			links.forEach(a => a.classList.toggle('gr-on', a === on));
			for (const d of nav.querySelectorAll('div')) {
				if (!d.children.length && d.textContent.trim() && d.nextElementSibling && d.nextElementSibling.querySelector('a')) addCls(d, 'gr-ch-navhead');
			}
		}
		const h1 = shell.querySelector('h1');
		if (h1) {
			addCls(h1, 'gr-ch-title');
			// a heading written in capitals ("CHARTS OVERVIEW"): sentence case
			const t = h1.textContent.trim();
			h1.classList.toggle('gr-ch-caps', /[A-Z]{3}/.test(t) && t === t.toUpperCase());
			addCls(h1.parentElement.nextElementSibling, 'gr-ch-sub');
		}
		const main = (h1 && h1.closest('.Panel')) || shell;
		// list pages (top sellers, most played, weekly, monthly, yearly)
		if (!/^\/charts\/?$/.test(location.pathname)) {
			hookChartList(main);
			return;
		}
		// overview only from here: its cards are found by their computed
		// gradient, too costly to look for on the long list pages
		// cards: the boxes with Valve's gradient behind them (players online,
		// top selling, most played)
		for (const d of main.querySelectorAll('div')) {
			if (d.classList.contains('gr-ch-card') || (nav && nav.contains(d))) continue;
			const c = getComputedStyle(d);
			if (c.backgroundImage.includes('gradient') && d.getBoundingClientRect().width > 300) hook(d, 'gr-ch-card');
		}
		// rank rows ("2  AION 2") and the "See all 100 ..." buttons inside them
		for (const card of main.querySelectorAll('.gr-ch-card')) {
			for (const a of card.querySelectorAll('a')) {
				if (/\/charts\//.test(a.getAttribute('href') || '')) { addCls(a, 'gr-ch-more'); continue; }
				const rank = [...a.children].find(k => /^\d+$/.test(k.textContent.trim()) && !k.children.length);
				if (rank) { addCls(a, 'gr-ch-row'); addCls(rank, 'gr-ch-rank'); }
			}
			// the section label sits right before the card's box
			const label = card.previousElementSibling;
			if (label && !label.querySelector('a, img')) addCls(label, 'gr-ch-label');
		}
		// banners (weekly / monthly / yearly): a collage of capsules behind a link
		for (const d of main.querySelectorAll('div')) {
			if (d.classList.contains('gr-ch-collage') || d.querySelectorAll(':scope > img').length < 6) continue;
			addCls(d, 'gr-ch-collage');
			addCls(d.parentElement, 'gr-ch-banner');
		}
		// all section labels share one class: tag the rest from the first one
		const lab = main.querySelector('.gr-ch-label');
		const lk = lab && [...lab.classList].find(c => !c.startsWith('gr-'));
		if (lk) main.querySelectorAll('.' + CSS.escape(lk)).forEach(e => addCls(e, 'gr-ch-label'));
		// "More stats": a box of plain links
		for (const d of main.querySelectorAll('div')) {
			if (d.classList.contains('gr-ch-links') || d.children.length < 2) continue;
			if ([...d.children].every(k => k.tagName === 'A' && !k.querySelector('img')) && !d.closest('.gr-ch-card')) addCls(d, 'gr-ch-links');
		}
	}

	// chart list pages: the region / sort dropdown, the blurred art of the #1
	// game behind the header, the filter column of "All Games" (yearly and
	// monthly pages)
	function hookChartList(main) {
		// dropdown button: [label with a span] [chevron box with one svg]; its
		// menu opens as the button's sibling
		if (!main.querySelector('.gr-ch-selbtn')) for (const svg of main.querySelectorAll('div > div > svg')) {
			const chev = svg.parentElement, btn = chev.parentElement;
			if (btn.classList.contains('gr-ch-selbtn') || btn.children.length !== 2 || btn.lastElementChild !== chev || chev.children.length !== 1) continue;
			if (!btn.firstElementChild.querySelector('span') || !btn.textContent.trim() || btn.closest('table')) continue;
			if (btn.getBoundingClientRect().height > 48) continue;
			addCls(btn, 'gr-ch-selbtn');
			addCls(btn.parentElement, 'gr-ch-select');
		}
		for (const img of main.querySelectorAll('.Panel > img')) {
			if (!img.classList.contains('gr-ch-hero') && getComputedStyle(img).position === 'absolute') addCls(img, 'gr-ch-hero');
		}
		// week / month / year arrows: boxes with one empty child (the arrow is
		// drawn with borders); the box is a div when there is no next one
		if (!main.querySelector('.gr-ch-arrows')) for (const el of main.querySelectorAll('.Panel > div > :is(a, div):only-child')) {
			if (el.children.length !== 1 || el.firstElementChild.children.length || el.textContent.trim()) continue;
			const r = el.getBoundingClientRect();
			if (r.width < 40 || r.width > 70 || r.height < 28 || r.height > 46) continue;
			addCls(el, 'gr-ch-arrow');
			addCls(el.parentElement.parentElement, 'gr-ch-arrows');
		}
		for (const el of main.querySelectorAll('.gr-ch-arrows > div > :is(a, div):only-child:not(.gr-ch-arrow)')) addCls(el, 'gr-ch-arrow');
		// "All Games" (monthly and yearly): the same filter column and rows as
		// the "browse all" list on hub pages (web-hub.css)
		const input = main.querySelector('.DialogInput_Wrapper');
		const side = input && input.parentElement && input.parentElement.parentElement;
		if (side && !side.classList.contains('gr-fb-side') && side.parentElement && side.parentElement.querySelector('.LibraryAssetExpandedDisplay')) {
			addCls(side, 'gr-fb-side');
			addCls(side, 'gr-hub-filter');
			addCls(input.parentElement.nextElementSibling, 'gr-fb-groups');
		}
		for (const it of main.querySelectorAll('.LibraryAssetExpandedDisplay:not(.gr-hub-item)')) it.classList.add('gr-hub-item');
		// tier sections (Platinum, Gold, Silver, Bronze): Valve paints them in
		// the tier's colour; the glowing border is enough
		for (const sec of main.querySelectorAll('.SaleSectionCtn .SaleSectionForCustomCSS:not([data-gr-tier])')) {
			sec.dataset.grTier = getComputedStyle(sec).boxShadow === 'none' ? '0' : '1';
			if (sec.dataset.grTier === '1') addCls(sec, 'gr-ch-tier');
		}
	}

	// new community template (React: market, workshop ...): Valve's green
	// header band and glows. The header is the element that sets
	// --header-fill-opacity (its fill, glow and noise use it); green texts
	// in it and green-only radial glows behind sections are tagged for the
	// CSS (web-tokens.css). Item cards keep their rarity gradients.
	const isGreen = c => {
		const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
		return mx > 0 && c.g === mx && c.g - c.b > 25 && (mx - mn) / mx > 0.25;
	};
	function hookCommunityTemplate() {
		const ct = document.getElementById('CommunityTemplate');
		if (!ct) return;
		for (const el of ct.querySelectorAll('div:not([data-gr-ct])')) {
			el.dataset.grCt = '';
			const cs = getComputedStyle(el);
			const fill = cs.getPropertyValue('--header-fill-opacity').trim();
			if (fill && el.parentElement && getComputedStyle(el.parentElement).getPropertyValue('--header-fill-opacity').trim() !== fill) {
				hook(el, 'gr-ct-head');
				for (const t of el.querySelectorAll('span, p, div')) {
					const c = !t.childElementCount && t.textContent.trim() && parse(getComputedStyle(t).color);
					if (c && isGreen(c)) addCls(t, 'gr-ct-sub');
				}
			}
			const img = cs.backgroundImage;
			if (img.includes('radial-gradient') && !img.includes('url(') && !el.closest('a[href*="/listings/"]')) {
				const stops = [...img.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).filter(c => c && c.a > 0.05);
				if (stops.length && stops.every(isGreen)) addCls(el, 'gr-ct-glow');
			}
		}
	}

	// community notifications (".../notifications", the bell's "View All"):
	// header, entry cards and the filter column next to them
	function hookNotifications() {
		if (location.hostname !== 'steamcommunity.com' || !/^\/(id|profiles)\/[^/]+\/notifications\/?$/.test(location.pathname)) return;
		const app = document.getElementById('react_root');
		const btn = app && app.querySelector('button.DialogButton');
		if (!btn) return;
		// the filter column: the button's ancestor that sits next to the list
		let side = btn;
		while (side.parentElement && side.parentElement !== app && !(side.previousElementSibling && side.parentElement.children.length === 2)) side = side.parentElement;
		const body = side.parentElement;
		if (!body || body === app) return;
		addCls(document.documentElement, 'gr-notifs');
		hook(side, 'gr-nt-side');
		addCls(body.previousElementSibling, 'gr-nt-head');
		for (const el of side.querySelectorAll('div')) {
			if (!el.children.length && el.textContent.trim() && getComputedStyle(el).textTransform === 'uppercase') addCls(el, 'gr-nt-label');
		}
		for (const a of body.children[0].querySelectorAll('a[href]')) {
			const img = a.querySelector('img');
			if (!img) continue;
			// the card: the first box that holds both the logo and the texts
			let card = img.parentElement;
			while (card && card !== a && ![...card.children].some(c => c.tagName !== 'IMG' && !c.querySelector('img'))) card = card.parentElement;
			if (!card || card === a || card.classList.contains('gr-nt-card')) continue;
			hook(card, 'gr-nt-card');
			const text = [...card.children].find(c => !c.querySelector('img') && c.children.length >= 2);
			if (!text) continue;
			addCls(text.children[0], 'gr-nt-meta');
			addCls(text.children[1], 'gr-nt-name');
			if (text.children[2]) addCls(text.children[2], 'gr-nt-sub');
		}
	}

	// news hub (store.steampowered.com/news): sidebar, date sections, cards
	function hookNewsHub() {
		if (!document.body || !document.body.classList.contains('events_hub')) return;
		addCls(document.documentElement, 'gr-newshub');
		const root = document.querySelector('.page_content_ctn > div > div > .Panel');
		if (!root || root.children.length < 2) return;
		const side = root.children[0], main = root.children[root.children.length - 1];
		hook(side, 'gr-nh-side');
		hook(main, 'gr-nh-main');
		for (const el of side.querySelectorAll('div')) {
			const cs = getComputedStyle(el);
			const r = el.getBoundingClientRect();
			if (el.classList.contains('gr-nh-title')) continue;
			if (parseFloat(cs.fontSize) >= 28 && el.textContent.trim()) addCls(el, 'gr-nh-title');
			else if (r.width >= 380 && r.height >= 380) addCls(el, 'gr-nh-mark');
			// section labels: text right before a list of links (not the collapse
			// button or the search block, which also sit before link lists)
			else if (!el.querySelector('a, svg, input') && el.nextElementSibling && el.nextElementSibling.querySelector('a')) addCls(el, 'gr-nh-label');
		}
		side.querySelectorAll('a').forEach(a => addCls(a, 'gr-nh-link'));
		const opts = side.querySelector('.SVGIcon_Settings');
		if (opts && opts.parentElement) addCls(opts.parentElement.parentElement, 'gr-nh-opts');
		const search = side.querySelector('input');
		if (search) addCls(search.closest('.gr-nh-side > div > div > div') || search.parentElement, 'gr-nh-search');
		// date sections: a 24px uppercase heading followed by entries
		for (const head of main.querySelectorAll('div')) {
			if (head.classList.contains('gr-nh-sechead')) continue;
			const cs = getComputedStyle(head);
			if (cs.textTransform !== 'uppercase' || parseFloat(cs.fontSize) < 20 || !head.parentElement) continue;
			if (head.parentElement.firstElementChild !== head) continue;
			addCls(head, 'gr-nh-sechead');
			hook(head.parentElement, 'gr-nh-section');
		}
		for (const sec of main.querySelectorAll('.gr-nh-section')) {
			for (const item of sec.children) {
				if (item.classList.contains('gr-nh-sechead')) continue;
				addCls(item, 'gr-nh-item');
				const card = item.querySelector('a');
				if (card) addCls(card, 'gr-nh-card');
				for (const d of item.querySelectorAll('div')) {
					if (d.children.length > 1 || !d.textContent.trim()) continue;
					if (parseFloat(getComputedStyle(d).fontSize) >= 20) addCls(d, 'gr-nh-headline');
				}
			}
		}
	}

	// event detail overlay (news / patch notes) on store and community pages
	function hookEventModal() {
		const root = document.querySelector('.FullModalOverlay .ModalOverlayContent.active');
		if (!root) return;
		const banner = root.querySelector('.AppPartnerEventsBanner');
		if (banner) hook(banner, 'gr-ev-banner');
		for (const a of root.querySelectorAll('a')) {
			if (a.classList.contains('gr-ev-title') || parseFloat(getComputedStyle(a).fontSize) < 20) continue;
			let card = a.parentElement;
			while (card && card !== root && !(card.getBoundingClientRect().width >= 600 && getComputedStyle(card).backgroundColor !== 'rgba(0, 0, 0, 0)')) card = card.parentElement;
			if (!card || card === root) continue;
			addCls(a, 'gr-ev-title');
			hook(card, 'gr-ev-card');
			addCls(card.firstElementChild, 'gr-ev-head');
			if (card.children.length > 2) addCls(card.lastElementChild, 'gr-ev-foot');
		}
		// round close button and the up / down / app buttons next to the card
		for (const b of root.querySelectorAll('div')) {
			if (b.classList.contains('gr-ev-navbtn')) continue;
			const r = b.getBoundingClientRect();
			if (r.width !== 50 || r.height < 25 || r.height > 50) continue;
			if (getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)') continue;
			hook(b, 'gr-ev-navbtn');
		}
	}

	// store front: personal calendar day columns get Graphite surfaces from CSS
	function hookStoreHome() {
		for (const day of document.querySelectorAll('.personal_calendar_ctn .carousel__inner-slide > div')) {
			if (!day.classList.contains('gr-cal-day')) hook(day, 'gr-cal-day');
		}
	}

	// Store hubs and sale pages (category / genre pages, sales): Valve's React
	// "SaleSection" blocks. Readable class names do most of the work in
	// web-hub.css; here the parts without one get gr-hub-* classes, and the
	// panels we restyle are hooked so recolor leaves their surfaces alone.
	const hubOn = (els, on) => els.forEach((e) => e.classList.toggle('gr-hub-on', e === on));
	// the active tab of a tab row: the one with an extra (hashed) class of Valve's
	const activeTab = (tabs) => {
		const n = tabs.map((t) => [...t.classList].filter((c) => !c.startsWith('gr-')).length);
		const common = n.slice().sort((a, b) => n.filter((x) => x === b).length - n.filter((x) => x === a).length)[0];
		return tabs.find((t, i) => n[i] > common) || null;
	};
	function hookHub() {
		if (location.hostname !== 'store.steampowered.com' || !document.querySelector('.SaleSectionCtn')) return;
		// sticky tab row ("Trending, Action-Adventure, ...")
		for (const tc of document.querySelectorAll('.SaleSectionTabContainer')) {
			if (tc.parentElement) hook(tc.parentElement, 'gr-hub-tabbar');
			const row = tc.firstElementChild;
			if (!row) continue;
			const tabs = [...row.children];
			tabs.forEach((t) => addCls(t, 'gr-hub-tab'));
			if (tabs.length > 1) hubOn(tabs, activeTab(tabs));
		}
		// discovery queue banner, "DLC for your games"
		for (const q of document.querySelectorAll('.DiscoveryQueueCSS')) hook(q, 'gr-hub-dq');
		for (const d of document.querySelectorAll('.dlc_for_you > div:not([class=""])')) if (d.querySelector('.SaleSectionCarousel')) hook(d, 'gr-hub-panel');
		// "browse all" list: tabs, filter column, the big rows
		for (const sib of document.querySelectorAll('.sale_item_browser .SaleSectionForCustomCSS')) {
			hook(sib, 'gr-hub-browser');
			const first = sib.querySelector('.LibraryAssetExpandedDisplay');
			if (first) addCls(first.parentElement.previousElementSibling, 'gr-hub-filter');
			for (const it of sib.querySelectorAll('.LibraryAssetExpandedDisplay:not(.gr-hub-item)')) it.classList.add('gr-hub-item');
			// the tab row is the first row with several short text buttons
			const row = [...sib.querySelectorAll('div')].find((d) => d.children.length >= 4 && [...d.children].filter((c) => c.classList.contains('Focusable') && c.textContent.trim().length < 40).length >= 4);
			if (row) {
				const tabs = [...row.children].filter((c) => c.classList.contains('Focusable'));
				tabs.forEach((t) => addCls(t, 'gr-hub-btab'));
				hubOn(tabs, activeTab(tabs));
			}
		}
		hookHoverCards('.SaleSectionCtn .WishlistButtonText');
	}
	// big rows (also in the charts): the bar with the platforms and the price
	function hookHubItems() {
		for (const p of document.querySelectorAll('.gr-hub-item div > div > div > .StoreSalePriceWidgetContainer')) addCls(p.parentElement.parentElement.parentElement, 'gr-hub-foot');
	}
	// hover card over a capsule: [media with the star button] [capsule, price, name, tags, ...]
	// (hubs, sale pages and the cart's recommendations)
	function hookHoverCards(scope) {
		for (const txt of document.querySelectorAll(scope)) {
			const star = txt.parentElement;
			const media = star && star.parentElement;
			const card = media && media.parentElement;
			if (!card) continue;
			// what the CSS needs, whatever else is in there
			if (star.tagName === 'DIV' && media.tagName === 'A' && !card.matches('.LibraryAssetExpandedDisplay div')) addCls(card, 'gr-hub-card');
			if (star.classList.contains('WishlistButton') || star.closest('.LibraryAssetExpandedDisplay')) continue;
			addCls(star, 'gr-hub-star');
			if (card.children.length < 2) continue;
			hook(card, 'gr-hub-hover');
			// on the wishlist: Valve swaps the label text
			star.classList.toggle('gr-on', !/hinzuf|add to|añadir/i.test(txt.textContent));
			if (card.querySelector('.gr-hub-hname')) continue;
			const name = [...card.querySelectorAll('a > div')].find((d) => !d.children.length && parseFloat(getComputedStyle(d).fontSize) >= 18);
			addCls(name, 'gr-hub-hname');
		}
	}

	// Steam's own navigation bar, found by its search form: the bar, the panels in it,
	// the box with the field and its suggestions (web-store.css). Narrow windows have
	// another bar, without the form.
	function hookNavBar() {
		const parts = { 'gr-navfind': [], 'gr-navpart': [], 'gr-navbar': [] };
		const find = document.querySelector('form[role="search"]');
		if (find) parts['gr-navfind'].push(find.parentElement);
		for (let p = find && find.parentElement; p && !parts['gr-navbar'].length; p = p.parentElement) {
			if (p.matches('.responsive_page_content > div:first-child [class*="Panel"][class*="Focusable"]')) parts['gr-navpart'].push(p);
			if (p.matches('.responsive_page_content > div:first-child > div > div > div')) parts['gr-navbar'].push(p);
		}
		for (const c in parts) {
			for (const e of document.querySelectorAll('.' + c)) if (!parts[c].includes(e)) e.classList.remove(c);
			for (const e of parts[c]) addCls(e, c);
		}
	}

	// store navigation search button: Valve paints it bright blue on some pages
	function hookStoreNav() {
		if (location.hostname !== 'store.steampowered.com') return;
		for (const b of document.querySelectorAll('button')) {
			if (b.classList.contains('gr-navsearch')) continue;
			const r = b.getBoundingClientRect();
			if (r.top > 70 || r.height === 0 || r.width > 60) continue;
			const bg = parse(getComputedStyle(b).backgroundColor);
			if (bg && isBrightBlue(bg)) hook(b, 'gr-navsearch');
		}
	}

	// game page: React parts inside the legacy layout (shelves, side widgets,
	// user reviews) get gr-app-* / gr-rv-* classes; web-app.css styles them
	let appCount = -1;
	function hookAppPage() {
		if (!document.body.classList.contains('app') || location.hostname !== 'store.steampowered.com') return;
		const scope = document.querySelector('.page_content_ctn');
		if (!scope) return;
		const n = scope.getElementsByTagName('div').length;
		if (n === appCount) return; // nothing new rendered
		appCount = n;
		for (const p of document.querySelectorAll('.related_items_ctn > .page_content > div:not([class]) > div > .Panel')) hook(p, 'gr-app-shelf');
		for (const side of document.querySelectorAll('.rightcol.game_meta_data > div:not([class]):not([id])')) {
			for (const e of side.querySelectorAll('div')) {
				if (e.classList.contains('gr-app-side')) continue;
				if (getComputedStyle(e).backgroundImage.startsWith('linear-gradient') && e.getBoundingClientRect().width > 300) hook(e, 'gr-app-side');
			}
		}
		const rv = document.getElementById('app_reviews_hash');
		if (!rv) return;
		for (const e of rv.querySelectorAll('div')) {
			if (e.matches('.gr-rv-card, .gr-rv-head, .gr-rv-bar, .gr-rv-sum')) continue;
			const cs = getComputedStyle(e);
			if (cs.backgroundImage.startsWith('radial-gradient')) { hook(e, 'gr-rv-sum'); continue; }
			if (cs.backgroundColor !== 'rgba(0, 0, 0, 0.2)') continue;
			const r = e.getBoundingClientRect();
			// inside a card only the head has this background (it's as wide as
			// the card since Graphite stacks the card, so size alone can't tell)
			if (e.parentElement && e.parentElement.closest('.gr-rv-card')) {
				if (r.height < 70) hook(e, 'gr-rv-head');
				continue;
			}
			if (r.width > 1000) hook(e, r.height > 80 ? 'gr-rv-card' : 'gr-rv-bar');
			else if (r.width > 500 && r.height < 70) hook(e, 'gr-rv-head');
		}
	}

	const queue = new Set();
	let scheduled = false;
	// idle time, but at most 1s later: Chromium never runs idle callbacks on a
	// hidden page (Steam minimized) and seldom on a busy one
	const idle = window.requestIdleCallback
		? fn => window.requestIdleCallback(fn, { timeout: 1000 })
		: fn => setTimeout(() => fn({ timeRemaining: () => 8 }), 50);

	function flush(deadline) {
		scheduled = false;
		const t0 = performance.now();
		try { hookWishlist(); hookCart(); hookAddCart(); hookSpecials(); hookGallery(); hookReviews(); hookAwardDialog(); hookCharts(); hookStoreNav(); hookNewsHub(); hookNotifications(); hookCommunityTemplate(); hookEventModal(); hookStoreHome(); hookAppPage(); hookHub(); hookHubItems(); } catch (e) { /* never break the page */ }
		for (const root of queue) {
			queue.delete(root);
			if (!root.isConnected) continue;
			recolor(root);
			for (const el of root.querySelectorAll('*')) {
				if (el instanceof SVGPolygonElement) { svgFill(el); continue; }
				if (el instanceof SVGElement || el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'CANVAS') continue;
				recolor(el);
			}
			// (a callback that ran on its timeout has no idle time: allow a few ms)
			if (deadline.timeRemaining() < 2 && !(deadline.didTimeout && performance.now() - t0 < 8)) break;
		}
		if (queue.size) schedule();
	}
	function schedule() {
		if (!scheduled) { scheduled = true; idle(flush); }
	}
	function add(node) {
		if (node.nodeType === 1) { queue.add(node); schedule(); }
	}
	// what would be seen changing gets its class before it is painted (again and
	// again: React sets the classes of its elements anew)
	function atOnce() {
		holds();
		hookNavBar();
		hookHoverCards(':is(.SaleSectionCtn, .gr-cart-recs) .WishlistButtonText');
	}

	function start() {
		atOnce();
		add(document.body);
		new MutationObserver(muts => {
			atOnce();
			for (const m of muts) {
				if (m.type === 'childList') m.addedNodes.forEach(add);
				else if (m.type === 'attributes' && m.target.dataset) {
					// class change (selected / active state): drop our overrides so the
					// page's real color for the new state is visible, then re-evaluate
					const props = applied.get(m.target);
					if (props) { props.forEach(p => m.target.style.removeProperty(p)); applied.delete(m.target); }
					delete m.target.dataset[DONE];
					queue.add(m.target); schedule();
				}
			}
		}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
	}

	// (the same while the page is still coming in)
	(function early() {
		if (document.readyState !== 'loading') return;
		atOnce();
		requestAnimationFrame(early);
	})();
	if (document.body) start();
	else document.addEventListener('DOMContentLoaded', start, { once: true });
})();

/* @include marketing.js */
