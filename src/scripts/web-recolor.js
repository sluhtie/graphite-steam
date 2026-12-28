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

	// The page's name on <html> ("gr-p-recommender", "gr-p-labs gr-p-labs-search"):
	// pages whose class names are all hashed are styled by structure from there
	// (web-pages.css). Set right away, so nothing flashes; kept up to date, as
	// Valve's newer pages change the address without loading a page.
	const root = document.documentElement;
	let pageAt = null;
	// (only what is different: the whole page gets its styles anew with every class of <html>)
	const setNames = (prefix, names) => {
		const old = [...root.classList].filter(c => c.startsWith(prefix) && !names.includes(c)), add = names.filter(c => !root.classList.contains(c));
		if (old.length) root.classList.remove(...old);
		if (add.length) root.classList.add(...add);
	};
	const pageName = () => {
		if (location.hostname === 'help.steampowered.com') {
			if (!root.classList.contains('gr-help')) root.classList.add('gr-help');
			return;
		}
		if (location.hostname === 'steamcommunity.com') {
			// ("gr-com gr-c-app gr-c-app-guides", "gr-com gr-c-profile gr-c-profile-badges")
			if (pageAt === location.pathname) return;
			pageAt = location.pathname;
			const p = pageAt.toLowerCase().split('/').filter(Boolean), kind = /^(?:id|profiles|my)$/.test(p[0]) ? 'profile' : (p[0] || 'home').replace(/[^a-z]/g, '');
			const sub = (kind === 'profile' && p[0] === 'my' ? p[1] : p[/^(?:profile|app|groups)$/.test(kind) ? 2 : 1]) || '';
			setNames('gr-c-', ['gr-com', 'gr-c-' + kind, ...(/^[a-z]+$/.test(sub) ? [`gr-c-${kind}-${sub}`] : [])]);
			return;
		}
		if (location.hostname !== 'store.steampowered.com' || (pageAt === location.pathname && /\bgr-p-/.test(root.className))) return;
		pageAt = location.pathname;
		const seg = pageAt.toLowerCase().split('/').filter(s => /^[a-z][a-z_-]*$/.test(s)).slice(0, 2);
		setNames('gr-p-', ['gr-store', 'gr-p-' + (seg[0] || 'home'), ...(seg[1] ? ['gr-p-' + seg.join('-')] : [])]);
	};
	pageName();
	// Option "Font: Custom": the name of the font (scripts/custom-font.js). Every site remembers it,
	// so its next page has it from the start.
	(async () => {
		const set = name => { if (name) root.style.setProperty('--gr-font-custom', JSON.stringify(name)); else root.style.removeProperty('--gr-font-custom'); };
		try { set(localStorage.getItem('graphite-font')); } catch (e) { /* no storage */ }
		try {
			const r = await window.Millennium.callServerMethod('core', 'Core_GetBackendConfig', []);
			const { themes } = typeof r === 'string' ? JSON.parse(r) : r;
			const now = themes.conditions[themes.activeTheme], name = now.Font === 'Custom' ? now['Custom font'] : '';
			set(name);
			if (name) localStorage.setItem('graphite-font', name); else localStorage.removeItem('graphite-font');
		} catch (e) { /* Segoe UI */ }
	})();
	// What a page holds, also on <html>. (Not body:has(#...) in the CSS: one such rule
	// makes Chromium look through the whole page again whenever anything moves on it.)
	const HOLDS = { 'gr-has-legal': '#legal_box, #ssa_box', 'gr-has-history': '.rewards_token_summary', 'gr-has-ct': '#CommunityTemplate' };
	const holds = () => { for (const c in HOLDS) { const on = !!document.querySelector(HOLDS[c]); if (on !== root.classList.contains(c)) root.classList.toggle(c, on); } };

	const DONE = 'grRecolored';
	const applied = new WeakMap(); // element -> properties we set

	const parse = s => {
		const m = s && s.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/);
		return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
	};
	const lum = c => (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;

	// "Valve blue-grey": dark-ish, blue clearly above red, not a saturated hue
	// (up to #417a9b, the fill of its menus and hovered rows)
	const isSurfaceBlue = c => c.b > 20 && c.b - c.r >= 10 && c.b >= c.g && lum(c) < 0.45 && c.b - c.r <= 90;
	// bright Steam blues used for links / primary buttons / highlights
	const isBrightBlue = c => c.b > 180 && c.b - c.r > 90 && lum(c) > 0.3;

	// the green of its "buy" and "play" buttons (#75b022, #6fa720, #a4d007)
	const isButtonGreen = c => c.a > 0.5 && c.r >= 80 && c.r <= 170 && c.g >= 130 && c.g <= 220 && c.b <= 48 && c.g - c.r > 30;
	const greenButton = stops => stops.some(isButtonGreen) && stops.every(c => c.g > c.r && c.g - c.b > 40 && c.b < 60);
	// its light cards: pale blue, with dark text on them (#badff3)
	const isPaleSurface = c => c.a > 0.8 && c.b > 220 && c.b - c.r >= 25 && lum(c) > 0.7;

	// white and light grey fills; the elements that have one without the mouse
	const isLight = c => !!c && c.a > 0.5 && lum(c) > 0.7;
	const light = new WeakSet();

	const surface = l => (l < 0.075 ? '--gr-bg' : l < 0.115 ? '--gr-surface' : l < 0.17 ? '--gr-surface-2' : '--gr-surface-3');
	const alpha = (v, a) => (a >= 0.99 ? `var(${v})` : `color-mix(in srgb, var(${v}) ${Math.round(a * 100)}%, transparent)`);

	// legacy store markup that web-app.css restyles completely: never paint
	// surfaces or accent buttons there, only fix link text colors
	const OWN = [
		'.game_page_background_ctn', '.game_background_lighten', '.queue_actions_ctn',
		'.game_purchase_action', '#category_block', '.details_block',
		'.recommendation_noinfo', '#shareEmbedRow', '.sysreq_tabs', '.game_area_play_stats',
		'.game_area_already_owned', '.game_area_purchase_not_refundable',
		'.steam_curators_block .block_header', '[data-featuretarget="deck-verified-results"] a',
		// search page: filter column and result rows (web-search.css)
		'#additional_search_options', '#search_resultsRows', '.searchbar',
		// store front (web-store-home.css), the star on sale pages (web-hub.css),
		// the chart tables and the button under them (web-charts.css)
		'.home_page_body_ctn', '.WishlistButton', '.SteamChartsShell table', '.SteamChartsShell table ~ *',
		// the hardware pages (web-pages.css)
		'.gr-p-hardware .SaleSectionCtn',
		// Steam Support (web-help.css)
		'.gr-help #page_content', '.gr-hp-page'
	].join(',');

	// pages web-pages.css restyles completely, text colors included
	const QUIET = ['personalcalendar', 'recommender', 'steamawards'].map(p => `.gr-p-${p} #StoreTemplate section`).concat('.gr-p-remoteplay .page_content', '.steamawards_page .steamawards_page', '#hws_main', '.gr-p-stats .page_header_ctn', '.gr-p-stats .page_content', '.gr-p-about #responsive_page_template_content', '.mobile_apps_page', '.page_content_ctn.labs', '.gr-p-points-howitworks #Title', '.gr-cart-event', '.gr-ct-quiet').join(',');

	// discount chips ("-40%", also two in one: "-10%" "-29%") that only have a
	// hashed class: the element with the fill, or else the text itself
	const PCT = /^(?:[-\u2212]\d{1,3}\s?%\s*){1,2}$/;
	function isPct(el, cs) {
		if (el.childElementCount > 2 || !PCT.test(el.textContent.trim()) || el.closest('.gr-pct, .discount_pct, .StoreSaleDiscountBox, .bundle_base_discount') || insideMarked(el, 'gr-pct')) return false;
		const c = parse(cs.backgroundColor);
		return (!!c && c.a > 0.1) || !el.childElementCount;
	}

	// tooltips of the React pages: light grey, brighter towards the bottom
	const isTip = cs => cs.backgroundImage.startsWith('radial-gradient') && [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].every(m => isLight(parse(m[0])));

	// What an element needs goes on the plan ([element, [property, value] ...]) and is
	// written later, together with that of its neighbours (step, at the end). Writing
	// it here would make Chromium compute the page's styles anew for the next element.
	let fresh = new Map(); // element -> the color it has until its part of the plan is written
	const marks = new Map(); // element -> the class it gets then
	const insideMarked = (el, c) => { if (marks.size) for (let p = el; p; p = p.parentElement) if (marks.get(p) === c) return true; return false; };
	const note = (plan, el, cs, set) => {
		if (el.dataset) el.dataset[DONE] = '1';
		if (!set.length) return;
		plan.push([el, set]);
		if (set.some(([p]) => p === 'color')) fresh.set(el, cs.color);
	};
	function recolor(el, plan, later) {
		if (el.dataset && el.dataset[DONE]) return;
		const cs = getComputedStyle(el);
		// its color seems to come from the element around it, which gets another one:
		// look again when that is written
		if (later && fresh.get(el.parentElement) === cs.color) { fresh.set(el, cs.color); later.push(el); return; }
		const set = [];
		if (el.classList && isTip(cs)) marks.set(el, 'gr-tip');
		if (el.closest && (el.closest('.gr-tip') || insideMarked(el, 'gr-tip'))) { el.dataset[DONE] = '1'; return; }
		if (el.classList && isPct(el, cs)) {
			// (its colors are others with the class)
			marks.set(el, 'gr-pct');
			if (later) { fresh.set(el, cs.color); later.push(el); return; }
		}
		if (el.closest && (el.dataset.grRp || el.closest(QUIET))) { if (el.dataset) el.dataset[DONE] = '1'; return; }
		if (el.closest && el.closest(OWN)) {
			textColor(el, cs, set);
			note(plan, el, cs, set);
			return;
		}
		// parts restyled by Graphite's own CSS (see hooks below): leave their
		// surfaces alone, only fix text colors
		const hooked = !!(el.closest && el.closest('[data-gr-hook]'));
		if (hooked) {
			// bright Steam-blue buttons still become accent buttons, green ones too
			const hb = parse(cs.backgroundColor);
			if (hb && hb.a > 0.05 && isBrightBlue(hb)) set.push(['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-on-accent)']);
			const himg = cs.backgroundImage;
			if (himg && himg.includes('gradient') && !himg.includes('url(')) {
				const stops = [...himg.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).filter(Boolean);
				if (stops.some(c => (c.a > 0.5 && isBrightBlue(c)) || (isButtonGreen(c) && el.textContent.trim()))) set.push(['background-image', 'none'], ['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-on-accent)']);
				else if (stops.some(isBrightBlue)) set.push(['background-image', 'none']); // a faint glow
			}
			// a fade into Steam's blue (long reviews, the text of a video) ends in the card's color
			const fade = himg && himg.startsWith('linear-gradient') && !himg.includes('url(') ? [...himg.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])) : [];
			if (fade.length > 1 && fade.every(c => c && isSurfaceBlue(c)) && fade.some(c => c.a < 0.1)) {
				set.push(['background-image', himg.replace(/rgba?\([^)]+\)/g, m => `color-mix(in srgb, var(--gr-surface) ${Math.round(parse(m).a * 100)}%, transparent)`)]);
			}
			textColor(el, cs, set);
			note(plan, el, cs, set);
			return;
		}

		const bg = parse(cs.backgroundColor);
		if (isLight(bg)) light.add(el);
		// a light box with dark text (tooltips, chips): dark, with light text. White
		// behind a picture (QR codes) stays, and so do Graphite's own light fills
		if (isLight(bg) && ![accent(), ownText()].includes(cs.backgroundColor) && darkText(el, cs)) {
			set.push(['background-color', 'var(--gr-surface-3)']);
			el.dataset.grLit = '';
		} else if (bg && bg.a > 0.05) {
			if (isSurfaceBlue(bg)) set.push(['background-color', alpha(surface(lum(bg)), bg.a)]);
			else if (isBrightBlue(bg)) set.push(...brightFill(el));
		}

		const img = cs.backgroundImage;
		if (img && img !== 'none' && !img.includes('url(') && img.includes('gradient')) {
			const stops = [...img.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).filter(Boolean);
			if (greenButton(stops) && el.textContent.trim()) set.push(['background-image', 'none'], ['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-on-accent)'], ['text-shadow', 'none']);
			else if (stops.length && (stops.every(isPaleSurface) || (stops.every(isLight) && darkText(el, cs)))) {
				set.push(['background-image', 'none'], ['background-color', 'var(--gr-surface-2)']);
				el.dataset.grLit = '';
			}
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
		note(plan, el, cs, set);
	}

	// a bright Steam blue fill: buttons and badges become the accent, a see-through
	// one a tint of it; a large area (a highlighted chart range, a panel) only a
	// lighter surface, its text stays as it is
	function brightFill(el) {
		const r = el.getBoundingClientRect();
		const c = parse(getComputedStyle(el).backgroundColor);
		if (r.width > 220 && (r.height > 100 || (r.width > 420 && c && c.a < 0.5))) return [['background-color', 'var(--gr-surface-2)']];
		if (c && c.a > 0.05 && c.a < 0.5) return [['background-color', alpha('--gr-accent', c.a)]];
		return [['background-color', 'var(--gr-accent)'], ['color', 'var(--gr-on-accent)']];
	}

	// the review chart's zoom connector: a large SVG polygon in Valve blue-grey,
	// tinted like the zoomed range it leads to (icons are left alone)
	function svgFill(el, plan) {
		if (el.dataset[DONE]) return;
		el.dataset[DONE] = '1';
		const c = parse(getComputedStyle(el).fill);
		if (!c || c.a < 0.05 || !isSurfaceBlue(c)) return;
		const r = el.getBoundingClientRect();
		if (r.width > 16 && r.height > 60) plan.push([el, [['fill', 'var(--gr-surface-2)']]]);
	}

	// light-blue link / label text -> accent (only leaf-ish text elements);
	// Valve's grey-blue body text (#c6d4df, #8091a2 ...) -> Graphite's text greys
	function textColor(el, cs, set) {
		if (set.some(([p]) => p === 'color')) return;
		// dark text on a light card that has just been darkened
		const c = parse(cs.color);
		if (c && lum(c) < 0.35 && el.closest('[data-gr-lit]')) { set.push(['color', 'var(--gr-text)']); return; }
		if (el.childElementCount > 1) return;
		if (cs.color === accent()) return; // ours already; set inline, it would outlast the state it stands for
		const t = parse(cs.color);
		if (!t || t.a < 0.3) return;
		// (paragraphs in Valve's light blue, like guide descriptions, read as
		// body text, not as links)
		if (t.b > 170 && t.b - t.r > 60 && lum(t) > 0.35) { set.push(['color', el.textContent.trim().length > 80 ? 'var(--gr-text-2)' : 'var(--gr-accent-text)']); return; }
		if (isGreyBlueText(t)) {
			const l = lum(t);
			set.push(['color', `var(${l > 0.86 ? '--gr-text' : l > 0.6 ? '--gr-text-2' : '--gr-text-3'})`]);
		} else if (isDimBlueText(t)) set.push(['color', 'var(--gr-text-3)']);
		// lime of reduced prices, "Free", "Pre-purchase" (#beee11, #a4d007)
		else if (t.b <= 35 && t.r >= 160 && t.g >= 200 && t.g - t.r < 60) set.push(['color', 'var(--gr-sale)']);
	}
	const darkText = (el, cs) => { const c = parse(cs.color); return !!c && lum(c) < 0.42 && !!el.textContent.trim(); };
	// Graphite's colors as computed styles write them
	const written = {};
	function computed(name) {
		if (written[name] === undefined) {
			const p = document.createElement('i');
			p.style.cssText = `display:none;color:var(${name})`;
			// (not behind <body>: that is the last child then, and with rules for
			// :last-child Chromium computes the whole page anew)
			document.head.append(p);
			written[name] = getComputedStyle(p).color;
			p.remove();
		}
		return written[name];
	}
	const accent = () => computed('--gr-accent'), ownText = () => computed('--gr-text');
	// a light, clearly blue line color (#86b5d9 around Valve's review panels)
	const isPaleBlue = c => c.b > 170 && c.b - c.r > 40 && c.b >= c.g && lum(c) > 0.4;
	// a grey with a clear blue cast, as Valve's text colors have; saturated
	// blues (links, rarity) and other hues are left to the rules above
	const isGreyBlueText = c => {
		const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
		return c.b === mx && c.b - c.r >= 12 && (mx - mn) / mx < 0.4 && lum(c) > 0.3;
	};

	// the dark steel blue of labels and page numbers (#3b6e8c, #4c6c8c)
	const isDimBlueText = c => c.b <= 170 && c.b >= c.g && c.g > c.r && c.b - c.r > 40 && lum(c) > 0.25 && lum(c) < 0.5;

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
			.find(i => i.type === 'text' && !i.closest('form') && i.getBoundingClientRect().width > 150); // (the store search is a form)
		if (search) {
			const bar = search.parentElement;
			hook(bar, 'gr-wl-toolbar');
			const count = bar.nextElementSibling;
			if (count && !count.querySelector('a, input')) { hook(count, 'gr-wl-count'); sentenceCase([count, ...count.querySelectorAll('*')].filter(e => !e.children.length)); }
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
			if (!row || row.getBoundingClientRect().width < Math.min(600, innerWidth * 0.8)) continue;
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
			// remaining: "added on / remove" (the button with a cross and a word; top right
			// where it has none, on other people's lists), categories, details
			const rr = row.getBoundingClientRect();
			const added = rest.find(c => { const b = c.querySelectorAll('button'); return b.length === 1 && b[0].querySelector('svg') && b[0].textContent.trim(); })
				|| rest.find(c => { const r = c.getBoundingClientRect(); return r.top - rr.top < 30 && rr.right - r.right < 40; });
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

	// (adding a class an element already has would wake the observer below, over and over)
	const addCls = (el, c) => { if (el && !el.classList.contains(c)) el.classList.add(c); };
	// Takes elements through `work` side by side, up to each "yield": all of them look something up
	// (getComputedStyle, getBoundingClientRect), then all of them get their classes. One after the
	// other, every class would make Chromium compute the page's styles again for the next look. One
	// that is inside of another waits for that one's classes, they may change how it looks.
	function together(elements, work) {
		const level = new Map();
		for (const el of elements) {
			let p = el.parentElement;
			while (p && !level.has(p)) p = p.parentElement;
			level.set(el, p ? level.get(p) + 1 : 0);
		}
		for (let n = 0, all; (all = [...level].filter(([, l]) => l === n)).length; n++) {
			for (let runs = all.map(([el]) => work(el)); runs.length;) runs = runs.filter(run => !run.next().done);
		}
	}
	// texts written in capitals (not by CSS): web-base.css shows them in sentence case.
	// Where that takes more than lower case the text comes from an attribute:
	// "... FOR YOUR TV" keeps its abbreviation,
	const ABBR = /\b(?:VR|AR|XR|TV|PC|DLC|C?RPGs?|JRPGs?|FPS|RTS|MMO|PVP|PVE|OLED|LCD|HDR|USB|UI|AI|EULA|FAQ|GOTY)\b/g;
	// "RECOMMENDED WITH STEAM FRAME" its names,
	const NAMES = /\bsteam (?:frame|deck|machine|controller|link)\b|(?!^)\bsteam\b/gi;
	// and German its nouns ("ALLE 100 TOPSELLER ANZEIGEN"): there every word starts with
	// a capital but the first ones of these
	const SMALL = new Set(('der die das den dem des und oder für von vom im in am an auf aus mit zu zum zur bei nach alle mehr einmal jetzt online aktuell aktuelle aktuellen '
		+ 'meistgespielt meistgespielte meistgespielten meistverkaufte meistverkauften weitere weiteren neue neuen höchste beliebtesten empfohlene empfohlenen vorgeschlagene '
		+ 'anzeigen ansehen abstimmen herunterladen klicken entdecken erkunden kaufen spielen folgen').split(' '));
	const german = t => t.toLowerCase().replace(/\p{L}+/gu, (w, at) => (at && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
	// (the oldest pages don't name their language)
	const inGerman = () => (root.lang ? /^de\b/.test(root.lang) : /\bSteam_Language=german\b/.test(document.cookie));
	// the same for a plain text
	const plainCase = t => {
		const abbr = t.match(ABBR);
		let n = 0;
		return (inGerman() ? german(t) : t.toLowerCase()).replace(new RegExp(ABBR.source, 'gi'), m => (abbr ? abbr[n++] : m))
			.replace(NAMES, m => m.replace(/\b[a-z]/g, c => c.toUpperCase())).replace(/\p{L}/u, c => c.toUpperCase());
	};
	const sentenceCase = els => {
		const de = inGerman();
		for (const el of els) {
			const t = el.textContent.trim(), caps = /\p{Lu}{2}/u.test(t) && t === t.toUpperCase();
			const plain = caps && [...el.children].every(c => !c.childElementCount && /^(?:B|SPAN|STRONG)$/.test(c.tagName));
			const abbr = plain && t.match(ABBR), own = plain && (de || !!abbr || t.search(NAMES) >= 0), had = el.classList.contains('gr-caps-abbr');
			if (own && !had) {
				const cs = getComputedStyle(el);
				el.style.setProperty('--gr-caps-size', cs.fontSize);
				el.style.setProperty('--gr-caps-line', cs.lineHeight);
				el.style.setProperty('font-size', '0', 'important');
			} else if (had && !own) el.style.removeProperty('font-size');
			el.classList.toggle('gr-caps', caps && !own);
			el.classList.toggle('gr-caps-abbr', own);
			if (!own || el.dataset.grFrom === t) continue;
			let n = 0;
			const low = (de ? german(t) : t.toLowerCase()).replace(new RegExp(ABBR.source, 'gi'), m => (abbr ? abbr[n++] : m)).replace(NAMES, m => m.replace(/\b[a-z]/g, c => c.toUpperCase()));
			el.dataset.grFrom = t;
			el.dataset.grText = low[0].toUpperCase() + low.slice(1);
		}
	};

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
		// An empty cart has the same parts, but buttons instead of the links and no
		// price: there the summary is what stands right beside the license note
		const pay = [...page.querySelectorAll('a[href*="checkout.steampowered.com/checkout"]')], license = 'a[href*="subscriber_agreement"]';
		const empty = !pay.length;
		if (empty) { const all = [...page.querySelectorAll('button')]; pay.push(...all.filter(b => all.some(o => o !== b && o.textContent === b.textContent))); }
		const isTotal = p => (empty ? [...p.parentElement.children].some(o => o !== p && o.querySelector(license) && !pay.some(a => o.contains(a))) : leaves(p).some(l => MONEY.test(l.textContent)));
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
		// narrow windows: one column with everything in it
		if (!main) {
			const box = empty ? shown[0] : [...page.querySelectorAll('[role="combobox"]')].find(b => b.getBoundingClientRect().width > 0);
			main = box || null;
			while (main && main !== page && pay.filter(a => main.contains(a)).length < (empty ? 2 : 1)) main = main.parentElement;
			if (main === page) main = null;
			if (main) { addCls(main, 'gr-cart-main'); addCls(main.parentElement, 'gr-cart-cols'); }
		}
		// "This purchase will earn you ... trading cards": a box with a progress bar
		for (const b of main ? main.children : []) {
			const bar = [...b.querySelectorAll('div')].find(d => { const r = d.getBoundingClientRect(); return d.children.length === 1 && !d.textContent.trim() && r.height > 2 && r.height < 16 && r.width > 300; });
			if (bar) { addCls(b, 'gr-cart-event'); addCls(bar, 'gr-cart-track'); }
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
			while (p && p !== page && !isTotal(p)) p = p.parentElement;
			const none = !p || p === page;
			if (none && !empty) continue;
			if (none || p.querySelector('[role="combobox"]')) {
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
				if (part.querySelector(license)) addCls(part, 'gr-cart-license');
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
		if (empty && main && !main.firstElementChild.contains(pay[0])) addCls(main.firstElementChild, 'gr-cart-empty');
		// "Recommendations for you"
		if (main) {
			for (const c of main.children) {
				if (!c.querySelector('.CapsuleBottomBar, .CapsuleImageCtn') || !c.firstElementChild) continue;
				addCls(c, 'gr-cart-recs');
				addCls(c.firstElementChild, 'gr-cart-label');
				const grid = c.firstElementChild.nextElementSibling;
				if (grid) { addCls(grid, 'gr-cart-recgrid'); [...grid.children].forEach(it => addCls(it, 'gr-cart-rec')); }
			}
			hookHoverCards('.gr-cart-recs');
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
			// (while the awards are loading, the link next to the balance gives it away)
			if (!grid && !(d.querySelector('a[href*="points/howitworks"]') && d.querySelector('button'))) continue;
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
		const h2 = root.querySelector('h2');
		if (h2) addCls(h2.parentElement, 'gr-rv-top');
		// summary: [rule] [main score] [two side rows] [rule]
		const main = root.querySelector('.gr-rv-sum');
		if (main) {
			addCls(main, 'gr-rv-main');
			const row = main.parentElement;
			addCls(row, 'gr-rv-summary');
			for (const k of row.children) if (!k.children.length && k.getBoundingClientRect().height <= 2) addCls(k, 'gr-rv-rule');
			// a note about off-topic reviews between the title and it
			const note = row.previousElementSibling;
			if (note && note.previousElementSibling && note.previousElementSibling.classList.contains('gr-rv-top')) addCls(note, 'gr-rv-note');
			// the graph under it: one or two panels full of bars
			const graph = row.nextElementSibling;
			if (graph && !graph.classList.contains('gr-rv-bar') && graph.querySelectorAll('div').length > 20 && !graph.querySelector('button')) addCls(graph, 'gr-rv-graph');
		}
		// filter chips ("Your Languages x") and the "Showing ..." line under the bar
		const bar = root.querySelector('.gr-rv-bar');
		if (bar && bar.nextElementSibling) {
			addCls(bar.nextElementSibling, 'gr-rv-filters');
			bar.nextElementSibling.querySelectorAll('button').forEach(b => addCls(b, 'gr-rv-chip'));
			addCls(bar.nextElementSibling.nextElementSibling, 'gr-rv-count');
		}
		together(found, function* ({ card, body, content, helpful }) {
			hook(card, 'gr-rv-card');
			yield;
			// "Recently posted" cards: the author column is hidden (or missing),
			// the name sits in the head
			const first = card.firstElementChild;
			const compact = first === body || (first.classList.contains('gr-rv-author') ? first.dataset.grHidden === '1' : getComputedStyle(first).display === 'none');
			yield;
			if (compact && first !== body) first.dataset.grHidden = '1';
			card.classList.toggle('gr-rv-compact', compact);
			if (!compact) addCls(card.firstElementChild, 'gr-rv-author');
			addCls(body, 'gr-rv-body');
			// head: verdict icon, "Recommended" (or the name), hours
			const head = body.querySelector(':scope > a > div'), verdict = head && head.firstElementChild;
			if (head) {
				addCls(head, 'gr-rv-head');
				addCls(verdict, 'gr-rv-verdict');
			}
			addCls(content, 'gr-rv-content');
			yield;
			// not recommended: the text says so, or (compact cards, no text)
			// Valve's verdict icon is red instead of blue
			const vc = verdict && !verdict.classList.contains('gr-rv-verdict-seen') && parse(getComputedStyle(verdict).backgroundColor);
			const parts = [...content.children];
			// "Early Access Review", a blue badge before the date
			const early = parts[0] && !parts[0].children.length && (parts[0].classList.contains('gr-rv-early') || getComputedStyle(parts[0]).backgroundColor !== 'rgba(0, 0, 0, 0)');
			yield;
			if (verdict) {
				if (vc && vc.r > vc.b + 20) verdict.dataset.grNeg = '1';
				addCls(verdict, 'gr-rv-verdict-seen');
			}
			if (head) card.classList.toggle('gr-rv-neg', NEG.test(head.textContent) || (verdict && verdict.dataset.grNeg === '1'));
			if (early) addCls(parts.shift(), 'gr-rv-early');
			addCls(parts[0], 'gr-rv-posted');
			addCls(parts[1], 'gr-rv-text');
			addCls(helpful, 'gr-rv-helpful');
			const last = parts[parts.length - 1];
			if (last && last !== helpful && !last.querySelector('button')) addCls(last, 'gr-rv-found');
			yield;
			// "Reviewer's PC Specs" (a blue block between the text and the divider)
			const specs = parts.slice(2).filter(p => p !== helpful && p.tagName !== 'HR' && !p.querySelector('button') && !p.classList.contains('gr-rv-found')
				&& (p.classList.contains('gr-rv-specs') || getComputedStyle(p).backgroundColor !== 'rgba(0, 0, 0, 0)'));
			yield;
			specs.forEach(p => ownTree(p, 'gr-rv-specs'));
		});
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
		// (in narrow windows it is a row of links on top of the page: .gr-ch-bar)
		let nav = first;
		while (nav && nav.parentElement !== scope && nav.getBoundingClientRect().height < 400) nav = nav.parentElement;
		if (nav) {
			const bar = nav.getBoundingClientRect().height < 100, cls = bar ? 'gr-ch-bar' : 'gr-ch-nav';
			for (const e of scope.querySelectorAll('.gr-ch-nav, .gr-ch-bar')) if (e !== nav || !e.classList.contains(cls)) e.classList.remove('gr-ch-nav', 'gr-ch-bar');
			hook(nav, cls);
			const links = [...nav.querySelectorAll('a')];
			links.forEach(a => a.classList.toggle('gr-ch-navlink', !bar));
			const on = activeTab(links);
			links.forEach(a => a.classList.toggle('gr-on', a === on));
			for (const d of nav.querySelectorAll('div')) {
				if (!d.children.length && d.textContent.trim() && d.nextElementSibling && d.nextElementSibling.querySelector('a')) addCls(d, 'gr-ch-navhead');
			}
		}
		const h1 = shell.querySelector('h1');
		if (h1) {
			addCls(h1, 'gr-ch-title');
			sentenceCase([h1]);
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
			if (c.backgroundImage.includes('gradient') && d.getBoundingClientRect().width > 220) hook(d, 'gr-ch-card');
		}
		// rank rows ("2  AION 2") and the "See all 100 ..." buttons inside them
		for (const card of main.querySelectorAll('.gr-ch-card')) {
			for (const a of card.querySelectorAll('a')) {
				if (/\/charts\//.test(a.getAttribute('href') || '')) { addCls(a, 'gr-ch-more'); continue; }
				const rank = [...a.children].find(k => /^\d+$/.test(k.textContent.trim()) && !k.children.length);
				if (rank) { addCls(a, 'gr-ch-row'); addCls(rank, 'gr-ch-rank'); }
			}
			// (not the names of the games)
			sentenceCase([...card.querySelectorAll('.gr-ch-more, .gr-ch-row > div > div + div, :scope > div:not(:has(a)) span')]);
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
		sentenceCase([...main.querySelectorAll('.gr-ch-label:not(:has(b)), .gr-ch-label b, .gr-ch-banner > a')]);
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
		if (side && !side.classList.contains('gr-fb-side') && side.parentElement && side.parentElement.querySelector('.LibraryAssetExpandedDisplay, .StoreSaleWidgetOuterContainer')) {
			addCls(side, 'gr-fb-side');
			addCls(side, 'gr-hub-filter');
			addCls(input.parentElement.nextElementSibling, 'gr-fb-groups');
		}
		filterButton(main, main.querySelector('.gr-fb-side'));
		for (const it of main.querySelectorAll('.LibraryAssetExpandedDisplay:not(.gr-hub-item)')) it.classList.add('gr-hub-item');
		// tier sections (Platinum, Gold, Silver, Bronze): Valve paints them in
		// the tier's colour; the glowing border is enough
		for (const sec of main.querySelectorAll('.SaleSectionCtn .SaleSectionForCustomCSS:not([data-gr-tier])')) {
			sec.dataset.grTier = getComputedStyle(sec).boxShadow === 'none' ? '0' : '1';
			if (sec.dataset.grTier === '1') addCls(sec, 'gr-ch-tier');
		}
	}

/* @include community.js */

	// Steam Support's articles (help.steampowered.com/faqs): a link home, the article, a column beside it
	function hookSupport() {
		if (!root.classList.contains('gr-help')) return;
		const page = document.querySelector('.help_faqs #responsive_page_template_content > div:not([id]) > div > div');
		if (page && page.childElementCount === 1) hook(page.firstElementChild, 'gr-hp-lost'); // "Sorry, we could not find that page"
		const top = page && page.querySelector(':scope > a:first-child');
		const row = top && top.nextElementSibling;
		if (!row || !row.firstElementChild) return;
		hook(top.parentElement, 'gr-hp-page');
		hook(top, 'gr-hp-top');
		hook(row, 'gr-hp-row');
		const [article, side] = row.children, body = article.lastElementChild;
		hook(article, 'gr-hp-article');
		if (body && body.children.length > 1) {
			hook(body.children[0], 'gr-hp-title');
			hook(body.children[1], 'gr-hp-text');
		}
		if (side) hook(side, 'gr-hp-side');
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
		// news of one game: its name and picture stand above the list
		if (main.childElementCount > 1 && main.firstElementChild.querySelector('img')) addCls(main.firstElementChild, 'gr-nh-top');
		// "Follow some of these Steam Curators ...", between the days
		for (const b of main.querySelectorAll(':scope > div:not(.gr-nh-top) > div > div:not(.Panel)')) if (b.querySelector('.FollowButton')) addCls(b, 'gr-nh-curators');
		together(side.querySelectorAll('div:not(.gr-nh-title)'), function* (el) {
			const size = parseFloat(getComputedStyle(el).fontSize), r = el.getBoundingClientRect();
			yield;
			if (size >= 28 && el.textContent.trim()) addCls(el, 'gr-nh-title');
			else if (r.width >= 380 && r.height >= 380) addCls(el, 'gr-nh-mark');
			// section labels: text right before a list of links (not the collapse
			// button or the search block, which also sit before link lists)
			else if (!el.querySelector('a, svg, input') && el.nextElementSibling && el.nextElementSibling.querySelector('a')) addCls(el, 'gr-nh-label');
		});
		side.querySelectorAll('a').forEach(a => addCls(a, 'gr-nh-link'));
		const opts = side.querySelector('.SVGIcon_Settings');
		if (opts && opts.parentElement) addCls(opts.parentElement.parentElement, 'gr-nh-opts');
		const search = side.querySelector('input');
		if (search) addCls(search.closest('.gr-nh-side > div > div > div') || search.parentElement, 'gr-nh-search');
		// date sections: a 24px uppercase heading followed by entries
		together([...main.querySelectorAll('div:not(.gr-nh-sechead)')].filter(d => !d.closest('.gr-nh-top')), function* (head) {
			const { backgroundImage, textTransform, fontSize } = getComputedStyle(head);
			// several news of one game, tinted in its color
			const group = backgroundImage.includes('gradient') && (head.getBoundingClientRect().width > 700 || head.querySelector('.EventTileCarouselCtn'));
			yield;
			if (group) hook(head, 'gr-nh-group');
			if (textTransform !== 'uppercase' || parseFloat(fontSize) < 20 || !head.parentElement) return;
			if (head.parentElement.firstElementChild !== head) return;
			addCls(head, 'gr-nh-sechead');
			hook(head.parentElement, 'gr-nh-section');
		});
		// the same headings in narrow windows: smaller, and only their text in capitals
		together(main.querySelectorAll('div:only-child > span:first-child'), function* (t) {
			const { textTransform, fontSize } = getComputedStyle(t), head = t.parentElement.parentElement;
			yield;
			if (textTransform !== 'uppercase' || parseFloat(fontSize) < 17 || head.parentElement.firstElementChild !== head) return;
			addCls(head, 'gr-nh-sechead');
			hook(head.parentElement, 'gr-nh-section');
		});
		const items = [...main.querySelectorAll('.gr-nh-section > :not(.gr-nh-sechead)')], inItems = sel => new Set(items.flatMap(item => [...item.querySelectorAll(sel)]));
		items.forEach(item => addCls(item, 'gr-nh-item'));
		// "Major update": its picture once more behind the card, blurred
		// (the pictures themselves are too, until they have loaded)
		together(inItems('div:empty[style*="url("]'), function* (d) {
			const { position, filter } = getComputedStyle(d);
			yield;
			if (position === 'absolute' && filter.includes('blur')) addCls(d, 'gr-nh-blur');
		});
		together(inItems('a'), function* (card) {
			const box = card.querySelector('div') && card.getBoundingClientRect();
			yield;
			if (box && box.height > 45) addCls(card, 'gr-nh-card');
		});
		together([...inItems('div:not(.gr-nh-live, .gr-nh-onair)')].filter(d => d.children.length < 2 && d.textContent.trim()), function* (d) {
			const { backgroundColor, boxShadow, textTransform, fontSize } = getComputedStyle(d), fill = parse(backgroundColor);
			yield;
			// "Live", a broadcast, on black with a red glow
			if (fill && fill.a > 0.5 && lum(fill) < 0.02 && boxShadow !== 'none' && d.textContent.trim().length < 16) { d.classList.remove('gr-nh-kind'); addCls(d, 'gr-nh-onair'); return; }
			// "Live now", on lime
			if (fill && fill.a > 0.5 && fill.g > 150 && fill.b < 60) { d.classList.remove('gr-nh-kind'); addCls(d, 'gr-nh-live'); return; }
			if (textTransform === 'uppercase') addCls(d, 'gr-nh-kind');
			if (parseFloat(fontSize) >= 20) addCls(d, 'gr-nh-headline');
		});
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
			// (pictures of the game come before the texts)
			const parts = [...card.children].filter(c => c.tagName !== 'IMG');
			addCls(parts[0], 'gr-ev-head');
			parts.slice(1, -1).forEach(c => addCls(c, 'gr-ev-body'));
			if (parts.length > 2) addCls(parts[parts.length - 1], 'gr-ev-foot');
			else addCls(parts[1], 'gr-ev-body');
		}
		// round close button and the up / down / app buttons next to the card
		for (const b of root.querySelectorAll('div')) {
			if (b.classList.contains('gr-ev-navbtn')) continue;
			const r = b.getBoundingClientRect();
			if (r.width !== 50 || r.height < 25 || r.height > 50 || b.closest('.gr-ev-foot')) continue;
			if (getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)') continue;
			hook(b, 'gr-ev-navbtn');
		}
	}

	// Steam Awards: the finalist whose trailer runs
	function hookAwards() {
		if (!root.classList.contains('gr-p-steamawards')) return;
		for (const row of document.querySelectorAll('#Categories div:has(> .Panel > a > img)')) {
			const all = [...row.children].filter(c => c.classList.contains('Panel')), on = all.length > 2 && activeTab(all);
			all.forEach(e => e.classList.toggle('gr-on', e === on));
		}
		// the card of an award (it begins with an anchor), and the boxes around it
		for (const s of document.querySelectorAll('#Categories .Panel > span[id]')) {
			addCls(s.parentElement, 'gr-aw-card');
			for (let p = s.parentElement.parentElement, n = 0; p && p.id !== 'Categories' && n < 3; p = p.parentElement, n++) addCls(p, 'gr-aw-wrap');
		}
		sentenceCase([...document.querySelectorAll('#StoreTemplate section > .Panel > .Panel:first-child div:not(:has(div))')]);
	}

	// Steam Replay: what each colored box is, from its colors and size
	const isVivid = c => { const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b); return c.a > 0.15 && mx - mn > 40 && (mx - mn) / mx > 0.3; };
	function hookReplay() {
		if (!root.classList.contains('gr-p-replay')) return;
		for (const e of document.querySelectorAll('#StoreTemplate section > .Panel *:not([data-gr-rp], svg, svg *, img, video)')) {
			const cs = getComputedStyle(e), r = e.getBoundingClientRect(), bg = parse(cs.backgroundColor), img = cs.backgroundImage;
			if (!r.width || (img === 'none' && /url\(/.test(e.getAttribute('style') || ''))) continue; // not laid out or loaded yet
			const wide = r.width > innerWidth * 0.75, role = [];
			const filled = bg && bg.a > 0.05;
			if (e.querySelectorAll(':scope > img').length >= 12 && r.width > 900) role.push('art');
			else if (filled && r.width <= 16) role.push('keep'); // the key of a chart
			else if (wide && r.height > 60 && (filled || img !== 'none')) role.push(img.includes('url(') && cs.position === 'absolute' ? 'art' : parseFloat(cs.borderTopLeftRadius) > 4 ? 'card' : 'band');
			else if (e.matches('button, a, [role="button"]') && filled) role.push('btn');
			else if (r.height <= 44 && r.width > 60 && img.includes('gradient')) role.push('bar');
			else if (img.includes('gradient') || (filled && r.height > 44 && r.width > 60)) role.push(img.includes('url(') ? 'keep' : r.width > 380 && r.height > 150 ? 'card' : 'inner');
			else if (filled && (isVivid(bg) || lum(bg) > 0.6) && r.height <= 44 && r.width > 24 && e.textContent.trim()) role.push('chip');
			// colored text, and dark text that lost the light box it was made for
			const c = parse(cs.color);
			if (c && (isVivid(c) || lum(c) < 0.25) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) role.push('ink');
			e.dataset.grRp = role.join(' ');
		}
	}

	// Valve's hardware pages: headings and text in the template sections, and
	// line drawings among the pictures between them (attributes, as Valve's
	// code writes the class names anew)
	function hookHardware() {
		if (!root.classList.contains('gr-p-hardware')) return;
		for (const e of document.querySelectorAll('.SaleSectionCtn:is(.template_media_content, .template_media_overlay, .template_faq, .reservation_widget) *:not([data-gr-hw], svg, svg *, img, video)')) {
			if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
			e.dataset.grHw = !e.textContent.replace(/&nbsp;/gi, '').trim() ? 'none' : parseFloat(getComputedStyle(e).fontSize) >= 22 ? 'title' : 'text';
			if (e.dataset.grHw === 'title') for (const p of [e.parentElement, e.parentElement.parentElement]) if (p.closest('.SaleSectionCtn') !== p) p.dataset.grHwt = '';
		}
		sentenceCase([...document.querySelectorAll('.reservation_ctn > div:first-child[style]:not(:has(*))')]);
		// Valve's signs of buttons, ports and parts all come in this width; the mark
		// "Steam Frame compatible" is a small, wide one, black as well
		for (const i of document.querySelectorAll('.SaleSectionCtn.template_media_content img:not([data-gr-pic])')) {
			const w = i.naturalWidth;
			if (w) i.dataset.grPic = w === 928 || (w < 240 && w > 2 * i.naturalHeight) ? 'ink' : '';
		}
	}

	// personal calendar: today, the day with a class more than the others
	function hookCalendar() {
		if (!root.classList.contains('gr-p-personalcalendar')) return;
		const days = [...document.querySelectorAll('#StoreTemplate section .Panel > .Panel > .Panel')].filter(d => d.children.length === 2 && !d.firstElementChild.children.length && /\d/.test(d.firstElementChild.textContent));
		const on = days.length > 2 && activeTab(days);
		if (on) addCls(on, 'gr-on');
	}

	// account pages: the React ones get names for their menu and content
	function hookAccount() {
		if (!root.classList.contains('gr-p-account')) return;
		const nav = document.querySelector('#StoreTemplate .Panel:has(> a.Focusable:nth-child(6))');
		if (nav) {
			hook(nav, 'gr-acc-nav');
			const links = [...nav.children].filter(a => a.tagName === 'A'), on = activeTab(links);
			links.forEach(a => a.classList.toggle('gr-on', a === on));
			if (nav.nextElementSibling) hook(nav.nextElementSibling, 'gr-acc-main');
		}
		for (const g of document.querySelectorAll('.gr-acc-main .Panel > [id^="notificationgroup_"]')) addCls(g.parentElement, 'gr-acc-group');
		const tabs = document.querySelector('.two_column.right .Panel:has(> .ActiveTab)');
		if (tabs) {
			let box = tabs;
			while (box && getComputedStyle(box).paddingLeft === '0px' && !box.classList.contains('gr-acc-family')) box = box.parentElement;
			if (box && !box.classList.contains('two_column')) hook(box, 'gr-acc-family');
		}
	}

	// store front: personal calendar day columns get Graphite surfaces from CSS
	function hookStoreHome() {
		for (const c of document.querySelectorAll('.carousel_container')) {
			const dots = c.querySelector(':scope > .carousel_thumbs');
			c.classList.toggle('gr-single', !dots || dots.childElementCount < 2);
		}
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
		const common = tabs.length === 2 ? Math.min(...n) : n.slice().sort((a, b) => n.filter((x) => x === b).length - n.filter((x) => x === a).length)[0];
		return tabs.find((t, i) => n[i] > common) || null;
	};
	// narrow windows: the filter column is closed, with a button for it over the list
	function filterButton(box, filter) {
		const icon = box.querySelector('.SVGIcon_Filter');
		const open = !icon && filter && filter.parentElement.previousElementSibling; // (it reads "Close" then)
		if (icon) addCls(icon.parentElement.parentElement, 'gr-hub-fbtn');
		else if (open && open.children.length === 2 && open.firstElementChild.querySelector('svg')) addCls(open, 'gr-hub-fbtn');
	}
	function hookHub() {
		if (location.hostname !== 'store.steampowered.com' || !document.querySelector('.SaleSectionCtn')) return;
		// web-hub.css paints all of it. Where the page's name was only in its
		// header picture (sales, "Great on Deck"), the page title stands in.
		const outer = document.querySelector('.SaleOuterContainer');
		if (outer) {
			hook(outer, 'gr-sale');
			// every sale brings a stylesheet of its own: colored boxes, tabs, buttons
			if (!document.documentElement.classList.contains('gr-hw')) {
				for (const st of document.querySelectorAll('style:not([id], [media])')) if (/\.(?:SaleSection|SaleBackground|SaleOuter|SaleTab|partnersaledisplay|ContentHub)/.test(st.textContent)) st.media = 'not all';
			}
			const named = document.querySelector('.ContentHubTitle, .curator_name, .gr-hw, .SteamChartsShell h1');
			if (!named && !outer.dataset.grTitle) outer.dataset.grTitle = document.title.replace(/^(?:Steam|Valve)\s*:\s*/, '').trim();
			else if (named && outer.dataset.grTitle) delete outer.dataset.grTitle;
		}
		// sticky tab row ("Trending, Action-Adventure, ...")
		for (const tc of document.querySelectorAll('.SaleSectionTabContainer')) {
			if (tc.parentElement) hook(tc.parentElement, 'gr-hub-tabbar');
			const row = tc.firstElementChild;
			if (!row) continue;
			const tabs = [...row.children];
			tabs.forEach((t) => addCls(t, 'gr-hub-tab'));
			// (Valve underlines the open one)
			if (tabs.length > 1) hubOn(tabs, tabs.find((t) => { const c = parse(getComputedStyle(t, '::after').backgroundColor); return c && c.a > 0.1; }) || activeTab(tabs));
			// the open tab's list of tags, in one or two rows under it
			for (const list of (tc.parentElement || tc).querySelectorAll(':scope > div:not(.SaleSectionTabContainer) div')) {
				const subs = [...list.children].filter((c) => c.classList.contains('Panel') && c.children.length === 1 && c.firstElementChild.tagName === 'SPAN');
				if (subs.length < 2) continue;
				subs.forEach((t) => addCls(t, 'gr-hub-subtab'));
				hubOn(subs, activeTab(subs));
			}
		}
		// discovery queue banner, "DLC for your games"
		for (const q of document.querySelectorAll('.DiscoveryQueueCSS')) hook(q, 'gr-hub-dq');
		// "DLC for your games": the row "Show: Popular DLC first, ..."
		for (const d of document.querySelectorAll('.dlc_for_you > .Panel > div:first-child:not(:has(img)) > div')) {
			const opts = [...d.children].filter(c => c.classList.contains('Focusable'));
			if (opts.length < 2) continue;
			addCls(d.parentElement, 'gr-hub-switch');
			hubOn(opts, activeTab(opts));
		}
		// "browse all" list: tabs, filter column, the big rows
		for (const sib of document.querySelectorAll('.sale_item_browser .SaleSectionForCustomCSS')) {
			hook(sib, 'gr-hub-browser');
			// the filter column: the box around the search field that has the list next to it
			const filter = [...sib.querySelectorAll('.DialogInput_Wrapper')].map((i) => i.parentElement.parentElement).find((p) => p.nextElementSibling);
			addCls(filter, 'gr-hub-filter');
			filterButton(sib, filter);
			for (const b of sib.querySelectorAll('button:not(.gr-hub-more, .DialogButton)')) if (b.textContent.trim() && !b.querySelector('img, svg')) b.classList.add('gr-hub-more');
			for (const it of sib.querySelectorAll('.LibraryAssetExpandedDisplay:not(.gr-hub-item)')) it.classList.add('gr-hub-item');
			// the tab row is the first row with several short text buttons (not a game's
			// tags), or with fewer of them in capitals, until they are ours
			const isTab = (c) => c.classList.contains('Focusable') && !c.classList.contains('WidgetTag') && !!c.textContent.trim() && c.textContent.trim().length < 40;
			const row = [...sib.querySelectorAll('div')].find((d) => {
				const c = [...d.children].filter(isTab);
				if (!c.length || c.length >= 4) return c.length > 0;
				// (in narrow windows not in capitals, but next to the search field)
				const near = !!(c.length > 1 ? d.parentElement : d).querySelector('input');
				return c.every((t) => t.classList.contains('gr-hub-btab') || (!t.children.length && (near || getComputedStyle(t).textTransform === 'uppercase')));
			});
			if (row) {
				const tabs = [...row.children].filter(isTab);
				tabs.forEach((t) => addCls(t, 'gr-hub-btab'));
				hubOn(tabs, tabs.length > 1 ? activeTab(tabs) : tabs[0]);
			}
		}
		// "Filter by supported device" (controllers): the open one is white
		for (const box of document.querySelectorAll('.controller_type .SaleSectionForCustomCSS > div')) {
			const kinds = [...box.children].filter((c) => c.classList.contains('Focusable') && c.querySelector('svg'));
			if (kinds.length < 2) continue;
			kinds.forEach((t) => addCls(t, 'gr-hub-kind'));
			hubOn(kinds, activeTab(kinds));
		}
		sentenceCase([...document.querySelectorAll('.SaleSectionHeader:not(:has(*))')]);
		hookHoverCards('.SaleSectionCtn');
	}
	// big rows (cover, text, pictures) outside of the "browse all" lists; the bottom
	// bar of them all: platforms and price
	function hookHubRows() {
		for (const it of document.querySelectorAll('.SaleOuterContainer .LibraryAssetExpandedDisplay:not(.gr-hub-item)')) it.classList.add('gr-hub-item');
		// a bundle among the games: "Bundle, includes 2 items" and a row of covers
		for (const i of document.querySelectorAll('.StoreSaleWidgetOuterContainer [role="button"] > a > img')) {
			const covers = i.parentElement.parentElement.parentElement;
			addCls(covers, 'gr-wd-covers');
			addCls(covers.previousElementSibling, 'gr-wd-note');
			addCls(covers.parentElement, 'gr-wd-bundle');
		}
		for (const p of document.querySelectorAll('.gr-hub-item .StoreSalePriceWidgetContainer')) {
			const bar = p.parentElement.parentElement.parentElement;
			if (!bar.classList.contains('gr-hub-item') && bar.closest('.gr-hub-item')) addCls(bar, 'gr-hub-foot');
		}
		// (without a price: by its black)
		for (const s of document.querySelectorAll('.gr-hub-item [class*="SVGIcon_"][class*="Logo"]')) {
			for (let p = s.parentElement, n = 0; p && n < 6 && !p.matches('.gr-hub-item, .gr-hub-foot'); p = p.parentElement, n++) {
				if (getComputedStyle(p).backgroundColor === 'rgb(0, 0, 0)' && p.getBoundingClientRect().height < 70) { addCls(p, 'gr-hub-foot'); break; }
			}
		}
	}
	// hover card over a capsule: [media with the star button] [capsule, price, name, tags, ...]
	// (hubs, sale pages and the cart's recommendations)
	function hookHoverCards(scope, within = document) {
		for (const txt of within.querySelectorAll('.WishlistButtonText')) {
			if (!txt.closest(scope)) continue;
			const star = txt.parentElement;
			if (!star || star.classList.contains('WishlistButton') || star.closest('.LibraryAssetExpandedDisplay')) continue;
			const media = star.parentElement;
			const card = media && media.parentElement;
			if (!card || card.children.length < 2) continue;
			hook(card, 'gr-hub-hover');
			addCls(star, 'gr-hub-star');
			// on the wishlist: Valve swaps the label text
			star.classList.toggle('gr-on', !/^\s*\+|hinzuf|add to|añadir|ajouter|добав|^\s*в\s+желаемое/i.test(txt.textContent));
			const name = [...card.querySelectorAll('a > div')].find((d) => !d.children.length && parseFloat(getComputedStyle(d).fontSize) >= 18);
			addCls(name, 'gr-hub-hname');
		}
	}

	// "VORGESCHLAGENE KURATOREN" next to a link, on a page without React
	function hookCurators() {
		if (!inGerman()) return;
		for (const h of document.querySelectorAll('.curator_recommendation_capsule h2, .curator_recommendation_capsule h2 b')) {
			for (const n of h.childNodes) if (n.nodeType === 3 && /\p{Lu}{4}/u.test(n.data) && n.data === n.data.toUpperCase()) n.data = german(n.data);
		}
	}

	// Steam's own navigation bar, found by its search form: the bar (in the page's
	// color, not the menus that open from it), the panels in it, the box with the field
	// and its suggestions. Narrow windows have another bar, without the form.
	const painted = new WeakSet();
	function hookNavBar() {
		if (location.hostname !== 'store.steampowered.com') return;
		const parts = { 'gr-navbar': [], 'gr-navpart': [], 'gr-navfind': [] };
		const find = document.querySelector('form[role="search"]'), nav = find && find.closest('[role="navigation"]');
		if (nav && nav.parentElement) {
			parts['gr-navbar'].push(nav.parentElement);
			parts['gr-navfind'].push(find.parentElement);
			for (let p = find; p !== nav.parentElement; p = p.parentElement) if (p.classList.contains('Panel')) parts['gr-navpart'].push(p);
		}
		for (const c in parts) {
			for (const e of document.querySelectorAll('.' + c)) {
				if (parts[c].includes(e)) continue;
				e.classList.remove(c);
				if (painted.delete(e)) e.style.removeProperty('background');
			}
			for (const e of parts[c]) addCls(e, c);
		}
		for (const bar of parts['gr-navbar']) {
			if (painted.has(bar)) continue;
			painted.add(bar);
			bar.style.setProperty('background', 'var(--gr-bg)', 'important');
			bar.dataset[DONE] = '1';
		}
	}

	// the search button of that bar: Valve paints it bright blue on some pages
	function hookStoreNav() {
		sentenceCase([...document.querySelectorAll('#footer h3, #steam_curators_home_suggested_curators, .gr-p-remoteplay :is(.together_block_title, .rpt_anywhere_apps_header), #hws_main :is(.chartInfoLink, .col_header, #main_stats_header), .stats_page .col_header, .explore_rightcol_header, .gr-help :is(.help_section_text, .help_section_small_header, .help_request_headers .col)')]);
		if (location.hostname !== 'store.steampowered.com') return;
		for (const b of document.querySelectorAll('.gr-navbar button')) {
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
		if (location.hostname !== 'store.steampowered.com' || !(document.body.classList.contains('app') || /\bgr-p-(?:bundle|sub)\b/.test(root.className))) return;
		const scope = document.querySelector('.page_content_ctn');
		if (!scope) return;
		const n = scope.getElementsByTagName('div').length;
		if (n === appCount) return; // nothing new rendered
		appCount = n;
		for (const p of document.querySelectorAll('.related_items_ctn > .page_content > div:not([class]) > div > .Panel')) {
			hook(p, 'gr-app-shelf');
			// its head: the first row with a text and a link
			const head = [...p.children].find(c => c.textContent.trim() && c.querySelector('a'));
			if (!head) continue;
			addCls(head, 'gr-shelf-head');
			// nothing but "Follow ... to get notified" in it
			const list = head.nextElementSibling;
			if (list && list.classList.contains('Panel')) {
				list.classList.toggle('gr-shelf-empty', !list.querySelector('.carousel, .CapsuleImageCtn'));
				// (or next to the only other game)
				let ask = list.querySelector('.CapsuleImageCtn') && list.querySelector('.FollowButton');
				while (ask && ask.parentElement !== list && !ask.parentElement.querySelector('.CapsuleImageCtn')) ask = ask.parentElement;
				addCls(ask, 'gr-shelf-follow');
			}
			for (const e of head.querySelectorAll('a, div')) {
				if (!e.textContent.trim() || e.matches('.gr-shelf-name, .gr-shelf-all') || e.closest('.FollowButton') || [...e.childNodes].every(n => n.nodeType !== 3)) continue;
				addCls(e, e.tagName === 'A' && e.className ? 'gr-shelf-all' : 'gr-shelf-name');
			}
		}
		sentenceCase([...document.querySelectorAll('.game_page_autocollapse_readmore, .bundle_label')]);
		for (const side of document.querySelectorAll('.rightcol.game_meta_data > div:not([class]):not([id])')) {
			for (const e of side.querySelectorAll('div')) {
				if (e.classList.contains('gr-app-side')) continue;
				if (getComputedStyle(e).backgroundImage.startsWith('linear-gradient') && e.getBoundingClientRect().width > 300) hook(e, 'gr-app-side');
			}
		}
		// hidden achievements. A class: with "[style...] > div" in the CSS every change of
		// a style attribute, anywhere, makes Chromium compute all divs below it anew
		for (const e of document.querySelectorAll('.gr-app-side [style*="--icon-size"] > div:only-child')) addCls(e, 'gr-app-noicon');
		const rv = document.getElementById('app_reviews_hash');
		if (!rv) return;
		const full = rv.getBoundingClientRect().width * 0.83;
		for (const e of rv.querySelectorAll('div')) {
			if (e.matches('.gr-rv-card, .gr-rv-head, .gr-rv-bar, .gr-rv-sum')) continue;
			const cs = getComputedStyle(e);
			if (cs.backgroundImage.startsWith('radial-gradient')) { if (!isTip(cs)) hook(e, 'gr-rv-sum'); continue; }
			if (cs.backgroundColor !== 'rgba(0, 0, 0, 0.2)') continue;
			const r = e.getBoundingClientRect();
			// inside a card only the head has this background (it's as wide as
			// the card since Graphite stacks the card, so size alone can't tell)
			if (e.parentElement && e.parentElement.closest('.gr-rv-card')) {
				if (r.height < 70) hook(e, 'gr-rv-head');
				continue;
			}
			if (r.width > full) hook(e, r.height > 80 ? 'gr-rv-card' : 'gr-rv-bar');
			else if (r.width > 500 && r.height < 70) hook(e, 'gr-rv-head');
		}
	}

	// Colors an element only has under the mouse can't be read before: look at
	// them when it gets there. :hover already applies when the event arrives, so
	// the class lands in the same frame (web-base.css, .gr-hov).
	const seen = new WeakSet();
	const steamBlue = c => c && c.a > 0.05 && (isBrightBlue(c) || isSurfaceBlue(c));
	function hover(ev) {
		for (let el = ev.target, n = 0; el && el !== document.body && n < 6; el = el.parentElement, n++) {
			if (!(el instanceof HTMLElement) || seen.has(el) || !el.dataset[DONE]) continue;
			seen.add(el);
			const cs = getComputedStyle(el), img = cs.backgroundImage;
			const stops = img.includes('gradient') && !img.includes('url(') ? [...img.matchAll(/rgba?\([^)]+\)/g)].map(m => parse(m[0])).filter(Boolean) : [];
			const grad = stops.some(steamBlue) || greenButton(stops);
			const bg = parse(cs.backgroundColor), t = parse(cs.color), turned = isLight(bg) && !light.has(el) && cs.backgroundColor !== accent();
			if (grad || turned || steamBlue(bg)) el.classList.add('gr-hov');
			if (t && cs.color !== accent() && (turned ? lum(t) < 0.4 : t.b > 170 && t.b - t.r > 60 && lum(t) > 0.35)) el.classList.add('gr-hov-text');
		}
	}

	// Boxes known by what they hold or what follows them: [class it gets, the way there].
	// Not div:has(> .EventDetail) in the CSS: such a rule is tried on every box of the page,
	// and from then on Chromium computes all of them anew whenever one is added (the news
	// hub: 36 ms each time it loads more). Set by the observer, before anything is painted.
	const up = (el, n) => { while (el && n--) el = el.parentElement; return el; };
	const BOXES = {
		EventDetail: [['gr-art-in', e => up(e, 1)], ['gr-art-col', e => up(e, 2)], ['gr-art-page', e => up(e, 3)], ['gr-art-head', e => e.previousElementSibling]],
		AppSummaryWidgetCtn: [['gr-art-app', e => up(e, 1)], ['gr-art-about', e => up(e, 2)], ['gr-art-band', e => up(e, 3)]],
		'gr-nh-live': [['gr-nh-liverow', e => up(e, 1)], ['gr-nh-livebox', e => up(e, 2)]],
		SaleBackgroundCtn: [['gr-hub-strip', e => e.previousElementSibling]],
		'gr-hub-filter': [['gr-hub-fcol', e => up(e, 1)]],
	};
	function setBoxes(cls, boxes) {
		const now = new Set(boxes);
		for (const b of [...document.getElementsByClassName(cls)]) if (!now.has(b)) b.classList.remove(cls);
		for (const b of now) addCls(b, cls);
	}
	const INNER = '#CommunityTemplate :is([style*="--background: var(--color-dull-4)"], [style*="--background: var(--color-dull-5)"], [style*="--background: var(--color-dull-6)"]):not(.gr-ct-band) [style*="--background: var(--color-dull-"]';
	function boxes() {
		if (root.classList.contains('gr-c-market')) setBoxes('gr-mk-inner', document.querySelectorAll(INNER));
		if (location.hostname !== 'store.steampowered.com') return;
		for (const name in BOXES) {
			const found = [...document.getElementsByClassName(name)];
			for (const [cls, way] of BOXES[name]) setBoxes(cls, found.map(way).filter(b => b && b.tagName === 'DIV'));
		}
		// an article's art stands before it, or before a box around it
		const art = [];
		for (const e of document.getElementsByClassName('EventDetail')) {
			for (let b = e.parentElement; b && b.id !== 'responsive_page_template_content'; b = b.parentElement) {
				const before = b.tagName === 'DIV' && b.previousElementSibling;
				if (before && before.tagName === 'DIV' && !before.querySelector('.EventDetail, a, button')) art.push(before);
			}
		}
		setBoxes('gr-art-pic', art);
		// empty cells of a row that is not full: at both ends, or as wide as the others
		const edges = [], cells = [];
		for (const row of document.getElementsByClassName('SaleSectionContainer')) {
			const centered = (row.getAttribute('style') || '').includes('fr repeat(');
			for (const c of row.children) if (c.matches(':empty') && (!centered || c === row.firstElementChild || c === row.lastElementChild)) (centered ? edges : cells).push(c);
		}
		setBoxes('gr-hub-edge', edges);
		setBoxes('gr-hub-cell', cells);
	}

	// Augmented Steam marks owned, wishlisted ... games in colors picked in its options. Its
	// own sheet gives them to [data-ashcolor]: read there, handed on to web-plugins.css
	let asColors = false;
	function hookAugmented() {
		if (asColors || !document.querySelector('[data-ashbg], [data-ashcolor], [data-ashoutline]')) return;
		const probe = document.createElement('i');
		probe.style.display = 'none';
		document.head.append(probe);
		const plain = getComputedStyle(probe).color;
		for (const name of ['owned', 'wishlisted', 'followed', 'waitlisted', 'collected', 'ignored', 'ignoredOwned']) {
			probe.dataset.ashcolor = name;
			const { color } = getComputedStyle(probe);
			if (color !== plain) { root.style.setProperty('--as-' + name.toLowerCase(), color); asColors = true; }
		}
		probe.remove();
	}

	const HOOKS = [
		pageName, holds, hookCalendar, hookAwards, hookReplay, hookHardware, hookAccount, hookWishlist, hookCart, hookAddCart, hookGallery, hookReviews,
		hookAwardDialog, hookCharts, hookStoreNav, hookCurators, hookNewsHub, hookNotifications, hookCommunityTemplate, hookAddFriend, hookEditProfile, hookBroadcast, hookSupport, hookLabels, hookEventModal, hookStoreHome, hookAppPage, hookHub, hookHubRows, hookAugmented
	];
	const queue = new Set();
	let scheduled = false, changed = true, todo = null; // todo: what is left of the subtree in work
	// idle time, but at most 1s later: Chromium never runs idle callbacks on a
	// hidden page (Steam minimized) and seldom on a busy one
	const idle = window.requestIdleCallback
		? fn => window.requestIdleCallback(fn, { timeout: 1000 })
		: fn => setTimeout(() => fn({ timeRemaining: () => 8 }), 50);

	function* elements(root) {
		yield root;
		yield* root.querySelectorAll('*');
	}
	// A color that is still changing (a class has just changed, or one of the sheets came
	// late) isn't the one the element will have: look again when it is there.
	const settled = ([el, set]) => {
		const runs = el.getAnimations().filter(a => a instanceof CSSTransition && set.some(([p]) => p === a.transitionProperty));
		if (runs.length) Promise.allSettled(runs.map(a => a.finished)).then(() => { if (el.dataset) delete el.dataset[DONE]; add(el); });
		return !runs.length;
	};
	const write = plan => {
		for (const [el, c] of marks) el.classList.add(c);
		marks.clear();
		for (const [el, set] of plan.filter(settled)) {
			for (const [p, v] of set) el.style.setProperty(p, v, 'important');
			applied.set(el, set.map(([p]) => p));
		}
	};
	// a few hundred elements: look at all of them, then write
	function step() {
		const plan = [], later = [], rest = [];
		fresh = new Map();
		for (let n = 0; n < 250; n++) {
			if (!todo) {
				const next = queue.values().next().value;
				if (!next) break;
				queue.delete(next);
				if (next.isConnected) todo = elements(next);
				continue;
			}
			const { value: el, done } = todo.next();
			if (done) todo = null;
			else if (el instanceof SVGPolygonElement) svgFill(el, plan);
			else if (!(el instanceof SVGElement) && !/^(?:IMG|VIDEO|CANVAS)$/.test(el.tagName)) recolor(el, plan, later);
		}
		write(plan);
		fresh = new Map();
		for (const el of later) recolor(el, rest);
		write(rest);
	}
	function flush(deadline) {
		scheduled = false;
		const t0 = performance.now();
		// (a callback that ran on its timeout has no idle time: allow a few ms)
		const time = () => (deadline.didTimeout ? 10 - (performance.now() - t0) : deadline.timeRemaining());
		if (changed) {
			changed = false;
			for (const f of HOOKS) { try { f(); } catch (e) { /* Valve changed a page: the others still run */ } }
		}
		do step(); while ((todo || queue.size) && time() > 4);
		if (todo || queue.size) schedule();
	}
	function schedule() {
		if (!scheduled) { scheduled = true; idle(flush); }
	}
	function add(node) {
		if (node.nodeType === 1) { queue.add(node); schedule(); }
	}
	// What would be seen changing gets its class before it is painted: the tab bar
	// of a hub, hover cards, tooltips (two boxes with an inline position around
	// the text). Not with :has() in the CSS: Valve's banners move in every frame,
	// and Chromium then checks such rules anew for all of the page.
	const TIP = 'div[style^="display: block"] > div[style^="left:"][style*="top:"] > div:only-child';
	function atOnce(node) {
		if (node.nodeType !== 1 || !/^(?:DIV|BODY)$/.test(node.tagName)) return;
		for (const t of node.getElementsByClassName('SaleSectionTabContainer')) hook(t.parentElement, 'gr-hub-tabbar');
		hookHoverCards('.SaleSectionCtn, .gr-cart-recs', node);
		const tip = node.closest(TIP) || node.querySelector(TIP);
		if (tip && !tip.querySelector('img, video, button, input, a')) addCls(tip, 'gr-tip');
	}

	function start() {
		holds();
		hookNavBar();
		boxes();
		atOnce(document.body);
		add(document.body);
		document.addEventListener('mouseover', hover, { capture: true, passive: true });
		// another width can bring another layout, and Valve's own sheets the first one,
		// without a change to the page itself
		const again = () => { changed = true; schedule(); };
		let resized = 0;
		addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(again, 200); });
		if (document.readyState !== 'complete') addEventListener('load', () => { again(); setTimeout(again, 1500); }, { once: true });
		new MutationObserver(muts => {
			changed = true;
			hookNavBar(); // (React sets the classes of its elements anew)
			boxes();
			for (const m of muts) {
				if (m.type === 'childList') m.addedNodes.forEach(n => { atOnce(n); add(n); });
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

	// while the page is still coming in: what is known by then, before it is painted
	(function early() {
		if (document.readyState !== 'loading') return;
		holds();
		hookNavBar();
		boxes();
		requestAnimationFrame(early);
	})();
	if (document.body) start();
	else document.addEventListener('DOMContentLoaded', start, { once: true });
})();

/* @include points.js */

/* @include marketing.js */
