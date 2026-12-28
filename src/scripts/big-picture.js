/*
 * Graphite in Big Picture (skin.json "Big Picture").
 *
 * Big Picture is a UI of its own with thousands of rules, and its blue-greys are written
 * into them one by one, in classes that change with every Steam update. So this goes the
 * other way round: it reads Steam's own style sheets once and puts Graphite's colors into
 * them, in place. Every rule keeps its selector, its strength and its position, so what
 * is focused, hovered, pressed or disabled still looks the part, and nothing has to run
 * while the UI is in use. The colors are written as variables: changed ones apply at once.
 *
 * - Blue-greys become the theme's greys, by brightness: from the background to the text.
 * - Steam's bright blues become the accent.
 * - Everything else stays: art, greens and reds, rarity colors, keyboard themes.
 * - Labels in spaced capitals become plain words, small corners the theme's.
 *
 * The rest of what Graphite does differently in shape is in src/bigpicture.css.
 * Runs in Big Picture's own windows only. Fully local; no network access.
 */
(() => {
	if (window.__graphiteBigPicture) return;
	window.__graphiteBigPicture = true;

	/* --- Colors -------------------------------------------------------------------------- */
	// brightness of a grey (0-255) -> where it lies between two of the theme's colors
	const RAMP = [[8, '--gr-bg'], [20, '--gr-bg'], [30, '--gr-surface'], [44, '--gr-surface-2'], [74, '--gr-surface-3'], [112, '--gr-text-3'], [152, '--gr-text-2'], [222, '--gr-text'], [256, '--gr-text']];
	const grey = v => {
		const i = Math.max(1, RAMP.findIndex(([at]) => v < at));
		const [low, a] = RAMP[i - 1], [high, b] = RAMP[i];
		const share = Math.round((v - low) / (high - low) * 100);
		if (a === b || share <= 4) return `var(${a})`;
		if (share >= 96) return `var(${b})`;
		return `color-mix(in srgb, var(${b}) ${share}%, var(${a}))`;
	};
	const withAlpha = (color, a) => (a >= 1 ? color : `color-mix(in srgb, ${color} ${Math.round(a * 1000) / 10}%, transparent)`);
	const TEXT = /^(?:color|fill|stroke|caret-color|-webkit-text-fill-color)$/;
	// one color of Steam's -> ours, or null: it stays
	const mapColor = (r, g, b, a, prop) => {
		if (!a) return null;
		// the line around what is in focus is a white one in Steam
		if (prop === 'outline-color') return Math.min(r, g, b) > 240 ? withAlpha('var(--gr-accent-text)', Math.min(1, a * 1.7)) : null;
		const max = Math.max(r, g, b), min = Math.min(r, g, b), v = 0.299 * r + 0.587 * g + 0.114 * b;
		// (a blue-grey: blue leads, by a little; greens and purples lean elsewhere)
		if (b > r + 3 && b >= g - 1 && r <= g + 9 && max - min <= 14 + max * 0.3 && max - min < 62) return withAlpha(grey(v), a);
		// Steam's blue, from sky to royal: dark shades of it are the accent on the background
		if (b >= 90 && b - r > 62 && b >= g && g >= r - 6 && b - g < 190) {
			if (b >= 170) return withAlpha(TEXT.test(prop) ? 'var(--gr-accent-text)' : 'var(--gr-accent)', a);
			return withAlpha(`color-mix(in srgb, var(--gr-accent) ${Math.round(b / 2.55)}%, var(--gr-bg))`, a);
		}
		return null;
	};
	const COLOR = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)|#([0-9a-f]{3,8})\b/gi;
	const mapValue = (value, prop) => value.replace(COLOR, (all, r, g, b, a, hex) => {
		let c = [+r, +g, +b, a === undefined ? 1 : +a];
		if (hex) {
			const h = hex.length < 6 ? [...hex].map(x => x + x).join('') : hex;
			if (h.length !== 6 && h.length !== 8) return all;
			c = [0, 2, 4, 6].map(i => (i === 6 ? (h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1) : parseInt(h.slice(i, i + 2), 16)));
		}
		return mapColor(...c, prop) || all;
	});

	/* --- Style sheets ----------------------------------------------------------------------- */
	// the on-screen keyboard has themes of its own, bought or chosen
	const KEYBOARD = ['.$(VirtualKeyboard)', '.$(VirtualKeyboardKey)'];
	const keep = selector => KEYBOARD.some(k => selector.includes(k));
	// (a shorthand with a variable in it has no longhands to read)
	const SHORT = ['background', 'border', 'border-color', 'border-top', 'border-bottom', 'border-left', 'border-right', 'outline', 'box-shadow'];
	const restyle = style => {
		// capitals with wide spacing are plain words in Graphite, and Steam's small corners are
		// the theme's (Corners: Sharp then goes for them as well)
		if (style.textTransform === 'uppercase') style.setProperty('text-transform', 'none', style.getPropertyPriority('text-transform'));
		if (/^(?:0?\.\d+|[1-9]\d*(?:\.\d+)?)(?:px|r?em)$/.test(style.letterSpacing)) style.setProperty('letter-spacing', '0', style.getPropertyPriority('letter-spacing'));
		const names = new Set();
		for (let i = 0; i < style.length; i++) names.add(style[i]);
		if (/var\(/.test(style.cssText)) for (const name of SHORT) if (style.getPropertyValue(name)) names.add(name);
		for (const name of names) {
			const value = style.getPropertyValue(name);
			if (name.endsWith('-radius') && /^[1-5](?:\.\d+)?px$/.test(value)) { style.setProperty(name, 'var(--gr-radius-sm)', style.getPropertyPriority(name)); continue; }
			if (!value || value.length > 4000 || (!value.includes('rgb') && !value.includes('#')) || value.includes('url(')) continue;
			const ours = mapValue(value, name);
			if (ours !== value) style.setProperty(name, ours, style.getPropertyPriority(name));
		}
	};
	const walk = rules => {
		for (const rule of rules) {
			if (rule.style && !(rule.selectorText && keep(rule.selectorText))) restyle(rule.style);
			if (rule.cssRules && rule.cssRules.length) walk(rule.cssRules);
		}
	};
	const done = new WeakSet();
	const recolor = link => {
		const { sheet } = link;
		if (!sheet || done.has(sheet) || !/\/css\//.test(link.href)) return;
		try {
			const { cssRules } = sheet;
			done.add(sheet);
			walk(cssRules);
		} catch (e) { /* not there yet: its load event comes */ }
	};

	/* --- Windows ----------------------------------------------------------------------------- */
	const own = node => (node.nodeName === 'LINK' && /\/themes\//.test(node.href)) || (node.nodeName === 'STYLE' && /^(?:RootColors|SystemAccentColorInject)$/.test(node.id));
	const dressed = new Set();
	const dress = doc => {
		if (doc.documentElement.classList.contains('gr-bp')) return;
		doc.documentElement.classList.add('gr-bp');
		const take = node => {
			if (node.nodeName !== 'LINK' || node.rel !== 'stylesheet') return;
			recolor(node);
			node.addEventListener('load', () => recolor(node));
		};
		doc.querySelectorAll('link[rel="stylesheet"]').forEach(take);
		// parts of the UI bring their sheets when they are first opened
		new MutationObserver(list => {
			for (const { addedNodes } of list) for (const node of addedNodes) {
				take(node);
				if (doc === document && own(node)) for (const other of dressed) lend(node, other);
			}
		}).observe(doc.head, { childList: true });
	};
	dress(document);
	// The main menu, quick access and the menus over a game are windows Steam opens from here.
	// Millennium doesn't know them, so they get the theme from this one.
	const lend = (node, doc) => { if (doc.defaultView) doc.head.append(doc.importNode(node, true)); else dressed.delete(doc); };
	const lendAll = win => {
		if (!win || win === window || dressed.has(win.document)) return;
		for (const node of document.head.children) if (own(node)) lend(node, win.document);
		dressed.add(win.document);
		dress(win.document);
	};
	const W = window.opener, A = W && W.MILLENNIUM_API;
	try {
		const views = A.findModuleExport(v => { try { return typeof v === 'function' && typeof v.GetUniqueBrowserViewName === 'function'; } catch (e) { return false; } });
		for (const name of views.m_setActiveBrowserViewNames) {
			if (/^Screensaver/.test(name)) continue;
			// open() hands out the window of this name. It would make one if it has just closed.
			const view = W.open('', name);
			if (view && view.document.getElementById('browserview_target')) lendAll(view); else if (view) view.close();
		}
		const { CreateView } = views.prototype;
		views.prototype.CreateView = function (...args) {
			const made = CreateView.apply(this, args);
			try { lendAll(this.GetViewWindow()); } catch (e) { /* as Steam made it */ }
			return made;
		};
		window.addEventListener('pagehide', () => { views.prototype.CreateView = CreateView; });
	} catch (e) { /* the menus stay Steam's */ }
})();
