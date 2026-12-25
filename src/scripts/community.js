	/*
	 * Community pages (steamcommunity.com); included into web-recolor.js.
	 *
	 * Most are Valve's older pages with readable class names and need no script.
	 * The newer ones (market, a game's workshop, achievements) are React apps in
	 * #CommunityTemplate whose class names change with every deploy: their parts are
	 * found by structure and get gr-ct-*, gr-ws-* and gr-mk-* classes, which
	 * web-template.css styles.
	 */
	const isGreen = c => {
		const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
		return mx > 0 && c.g === mx && c.g - c.b > 25 && (mx - mn) / mx > 0.25;
	};
	const CARD = 'a[href*="/listings/"]';
	let ctWidth = innerWidth;
	function hookCommunityTemplate() {
		const ct = document.getElementById('CommunityTemplate');
		if (!ct) return;
		// (narrow windows have parts of their own, hidden before)
		if (innerWidth !== ctWidth) {
			ctWidth = innerWidth;
			for (const el of ct.querySelectorAll('[data-gr-ct]')) delete el.dataset.grCt;
		}
		const wide = innerWidth, workshop = /\/workshop\b/.test(location.pathname);
		for (const el of ct.querySelectorAll(':is(div, img):not([data-gr-ct])')) {
			const r = el.getBoundingClientRect();
			// (not laid out yet, or of the layout for another width: next time)
			if (!r.width && !r.height && !(el.childElementCount && getComputedStyle(el).display === 'contents')) continue;
			const cs = getComputedStyle(el);
			el.dataset.grCt = '';
			// Valve's header band is the element that sets --header-fill-opacity (its fill,
			// glow and noise use it)
			const fill = cs.getPropertyValue('--header-fill-opacity').trim();
			if (fill && el.parentElement && getComputedStyle(el.parentElement).getPropertyValue('--header-fill-opacity').trim() !== fill) {
				hook(el, 'gr-ct-head');
				for (const t of el.querySelectorAll('span, p, div')) {
					const c = !t.childElementCount && t.textContent.trim() && parse(getComputedStyle(t).color);
					if (c && isGreen(c)) addCls(t, 'gr-ct-sub');
				}
			}
			if (el.closest(CARD) || el.closest('dialog, .ModalPosition, .recharts-wrapper')) continue;
			// headings in a color of their own (a workshop's own texts)
			if (workshop && !el.childElementCount && fs(el) >= 16) {
				const c = parse(cs.color);
				if (c && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 60) addCls(el, 'gr-ct-plain');
			}
			// what only decorates: pictures, patterns and lights laid behind the content
			const still = !el.closest('a, button, [role="button"]'), img = cs.backgroundImage, light = /(?:radial|conic)-gradient/.test(img) && !img.includes('url(');
			if (cs.position === 'absolute' && still) {
				const only = el.children.length === 1 && el.firstElementChild.tagName === 'IMG';
				if (el.tagName === 'IMG' ? r.width >= 200 : only && r.width >= wide * 0.6) { addCls(el, 'gr-ct-art'); continue; }
				if (!el.textContent.trim() && !el.querySelector('img, video, input, button, a, canvas') && (light || r.width * r.height > 40000)) { addCls(el, 'gr-ct-art'); continue; }
			}
			if (light && (r.width > 280 || r.height > 280)) addCls(el, 'gr-ct-flat');
			// boxes that fade to black
			if (still && r.width > 200 && r.height > 50 && r.width < wide - 20 && img.startsWith('linear-gradient') && [...img.matchAll(/rgba?\([^)]+\)/g)].every(m => /^rgba?\(0, 0, 0/.test(m[0]))) hook(el, 'gr-ct-box');
			// lights on ::before and ::after
			if (r.width > 280 && ['::before', '::after'].some(p => { const c = getComputedStyle(el, p); return /gradient/.test(c.backgroundImage) && c.content === '""' && parseFloat(c.height) > 60; })) addCls(el, 'gr-ct-dark');
			// bands of another color from edge to edge, black veils behind its sections
			const bg = parse(cs.backgroundColor) || (/^color\(/.test(cs.backgroundColor) && { a: 1, r: 1, g: 0, b: 0 });
			if (bg && (r.width >= wide - 20 ? bg.a > 0 && r.height > 60 : bg.a > 0.05 && bg.a < 0.8 && bg.r + bg.g + bg.b === 0 && r.width > 240)) addCls(el, 'gr-ct-flat');
			if (bg && bg.a > 0 && r.width >= wide - 20) addCls(el, 'gr-ct-band');
		}
		// (as wide as the window only until the page had its styles)
		for (const el of ct.querySelectorAll('.gr-ct-band')) if (el.getBoundingClientRect().width < wide - 20) el.classList.remove('gr-ct-band');
		// large green words ("to the Steam Community Market")
		for (const t of ct.querySelectorAll('span:not([data-gr-ct])')) {
			if (!t.getClientRects().length) continue;
			t.dataset.grCt = '';
			const c = !t.childElementCount && (fs(t) >= 16 || /^\/market\/?$/.test(location.pathname)) && !t.closest(CARD) && parse(getComputedStyle(t).color);
			if (c && isGreen(c)) addCls(t, 'gr-ct-sub');
		}
		// text fields: the field is a box inside of another box
		for (const i of ct.querySelectorAll('input:not([data-gr-ct], [type="checkbox"], [type="radio"], [type="range"])')) {
			if (!i.getBoundingClientRect().height) continue;
			i.dataset.grCt = '';
			for (let box = i.parentElement, n = 0; n < 4 && box !== ct && box.getBoundingClientRect().height < 52; n++, box = box.parentElement) {
				if (getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') continue;
				hook(box, 'gr-ct-field');
				break;
			}
		}
		// a list in a frame of Valve's blue (the tabs of narrow windows)
		for (const s of ct.querySelectorAll('select:not(.gr-ct-select)')) if (parseFloat(getComputedStyle(s.parentElement).borderTopWidth)) { addCls(s, 'gr-ct-select'); hook(s.parentElement, 'gr-ct-field'); }
		// buttons that are only an outline ("View All")
		for (const b of ct.querySelectorAll(':is(button, h2 > a):not([data-accent-color], .gr-ct-quiet)')) if (b.textContent.trim() && parseFloat(getComputedStyle(b).borderTopWidth)) hook(b, 'gr-ct-quiet');
		// title and section tabs of a game ("All, Discussions, Screenshots ...")
		const h1 = ct.querySelector('h1');
		addCls(h1, 'gr-ct-title');
		if (!ct.querySelector('.gr-ct-tabs')) {
			const link = [...ct.querySelectorAll('a[href*="/discussions"]')].find(a => a.getBoundingClientRect().top < 220);
			let row = link && link.parentElement;
			while (row && row !== ct && row.querySelectorAll('a').length < 5) row = row.parentElement;
			if (row && row !== ct && row.children.length >= 5) addCls(row, 'gr-ct-tabs');
		}
		for (const row of ct.querySelectorAll('.gr-ct-tabs')) {
			const tabs = [...row.children], on = activeTab(tabs);
			tabs.forEach(t => { addCls(t, 'gr-ct-tab'); t.classList.toggle('gr-on', t === on); });
			// "Store Page" next to the title
			const top = row.previousElementSibling;
			if (top) top.querySelectorAll('a:not(:has(h1))').forEach(a => hook(a, 'gr-ct-quiet'));
		}
		hookPlayer(ct);
		hookAchievements(ct, h1);
		hookWorkshop(ct);
		hookMarket(ct);
	}

	// a player's games, wishlist ...: whose, tabs, search and order, rows
	function hookPlayer(ct) {
		if (!/^\/(?:id|profiles)\//.test(location.pathname)) return;
		// [picture] name >> Games >> ...
		const who = ct.querySelector('a[href*="/id/"], a[href*="/profiles/"]');
		if (who && who.querySelector('img') && who.parentElement.children.length === 2) hook(who.parentElement, 'gr-ct-who');
		const base = document.getElementById('tabs_baseline');
		const row = base && [...base.parentElement.children].find(r => r.querySelectorAll(':scope > a').length > 2);
		if (!row) return;
		addCls(base, 'gr-ct-art');
		hook(row, 'gr-ct-tabs');
		const tabs = [...row.querySelectorAll(':scope > a')], on = activeTab(tabs);
		tabs.forEach(t => { addCls(t, 'gr-ct-tab'); t.classList.toggle('gr-on', t === on); });
		// a notice between tabs and list
		for (const k of row.parentElement.children) if (k !== row && k !== base && k.textContent.trim() && !k.querySelector('input, ul, select') && getComputedStyle(k).backgroundColor !== 'rgba(0, 0, 0, 0)') hook(k, 'gr-ct-box');
		// order: Playtime, Name ...
		for (const ul of ct.querySelectorAll('ul')) {
			const all = [...ul.querySelectorAll(':scope > li > button')], now = all.length > 1 && activeTab(all);
			if (all.length < 2) continue;
			hook(ul, 'gr-ct-order');
			all.forEach(b => b.classList.toggle('gr-on', b === now));
		}
		// the search: [field] [magnifier over it]
		for (const i of ct.querySelectorAll('input:not(.gr-ct-lone)')) {
			if (i.closest('.gr-ct-field') || !i.nextElementSibling || !i.nextElementSibling.querySelector('svg')) continue;
			addCls(i, 'gr-ct-lone');
		}
		// a game's menus and "...": quiet pills; what opens under them
		for (const b of ct.querySelectorAll('button:not(.gr-pl-btn)')) {
			const pop = b.nextElementSibling;
			if (!pop || getComputedStyle(pop).position !== 'fixed') continue;
			hook(b, 'gr-pl-btn');
			hook(pop, 'gr-pl-pop');
		}
		// "HOURS ON RECORD", "ACHIEVEMENTS"
		const caps = [...ct.querySelectorAll('.Panel span, .Panel a')].filter(s => !s.childElementCount && /\p{Lu}{3}/u.test(s.textContent) && s.textContent === s.textContent.toUpperCase() && fs(s) <= 13);
		caps.forEach(s => addCls(s, 'gr-pl-label'));
		sentenceCase(caps);
	}

	// a broadcast: "ABOUT THIS GAME", "MORE EVENTS FROM ..." in thin capitals
	function hookBroadcast() {
		if (!root.classList.contains('gr-c-broadcast')) return;
		for (const e of document.querySelectorAll('#application_root :is(div, span, a):not(.gr-thin, .gr-light)')) {
			const cs = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && getComputedStyle(e);
			if (cs && cs.fontWeight < 400) addCls(e, cs.textTransform === 'uppercase' ? 'gr-thin' : 'gr-light');
		}
		for (const t of document.querySelectorAll('.EventSectionTitle')) {
			const all = t.parentElement.lastElementChild;
			if (all !== t && all.classList.contains('Focusable')) hook(all, 'gr-ct-quiet');
		}
	}

	// "Add a friend": [title] [your code] [quick invite] [search]
	function hookAddFriend() {
		const h = document.querySelector('#subpage_container h1'), page = h && h.parentElement.parentElement;
		if (!page || page.classList.contains('gr-fa') || !page.querySelector('button.DialogButton')) return;
		hook(page, 'gr-fa');
		for (const c of page.children) {
			addCls(c, c.querySelector('h1') ? 'gr-fa-card' : 'gr-fa-title');
			for (const b of c.querySelectorAll(':scope > div > button.DialogButton')) addCls(b.parentElement, 'gr-fa-row');
		}
	}

	// "Edit profile": [its sections] [the open one]
	function hookEditProfile() {
		if (!/^\/(?:id|profiles)\/[^/]+\/edit\b/.test(location.pathname)) return;
		const link = document.querySelector('#react_root a.Focusable[href*="/edit/"]'), nav = link && link.parentElement, form = nav && nav.nextElementSibling;
		if (!form) return;
		hook(nav, 'gr-ed-nav');
		hook(form, 'gr-ed-form');
		// "GENERAL", "LOCATION" over the fields
		for (const e of form.querySelectorAll('div:not(:has(*), [class*="Dialog"], .gr-ed-sec)')) if (e.textContent.trim() && getComputedStyle(e).textTransform === 'uppercase') addCls(e, 'gr-ed-sec');
	}

	// a game's achievements, everybody's or a player's: [cover] [title, links], how many
	function hookAchievements(ct, h1) {
		if (!h1 || !/\/achievements\b/.test(location.pathname)) return;
		let head = h1;
		while (head !== ct && getComputedStyle(head).display !== 'grid') head = head.parentElement;
		if (head === ct) return;
		hook(head, 'gr-ach-head');
		for (const a of head.querySelectorAll('a')) {
			if (a.closest('h1') || a.querySelector('img') || !a.textContent.trim()) continue;
			if (a.getBoundingClientRect().height > 28) hook(a, 'gr-ct-quiet');
			else addCls(a, 'gr-ach-link');
		}
		// SteamDB's own list: "EARNED ACHIEVEMENTS: 4"
		sentenceCase([...ct.querySelectorAll('.steamdb_achievements_list > summary')]);
		// "(21 rare)" in gold
		for (const s of head.querySelectorAll('span')) if (!s.childElementCount && /^\(.*\)$/.test(s.textContent.trim())) addCls(s, 'gr-ct-sub');
		// "ACHIEVEMENTS (36)"
		const caps = [...ct.querySelectorAll('.Panel > div > span:first-child')].filter(s => !s.childElementCount && /\p{Lu}{3}/u.test(s.textContent) && s.textContent === s.textContent.toUpperCase());
		caps.forEach(s => addCls(s, 'gr-ach-label'));
		sentenceCase(caps);
	}

	// a game's workshop: [banner: picture, name, text] [Home, Browse, Your Items ...]
	function hookWorkshop(ct) {
		const nav = ct.querySelector('.gr-ws-nav') || [...ct.querySelectorAll('.Panel')].find(p => p.children.length >= 4 && p.children.length <= 9 && p.querySelector(':scope > a') && p.querySelector(':scope > .Panel > svg') && [...p.children].every(k => k.textContent.trim().length < 32));
		if (nav) {
			hook(nav, 'gr-ws-nav');
			const items = [...nav.children], on = activeTab(items);
			items.forEach(k => { addCls(k, 'gr-ws-navitem'); k.classList.toggle('gr-on', k === on); });
			const banner = nav.previousElementSibling;
			if (banner && banner.querySelector(':scope > img')) hook(banner, 'gr-ws-banner');
		}
		// "search" [settings of it]
		for (const g of ct.querySelectorAll('.SVGIcon_Settings')) hook(g.parentElement, 'gr-ws-gear');
		// items: [picture] [stars, name, author]
		for (const a of ct.querySelectorAll('.Panel > div > a[href*="/filedetails"]')) {
			const card = a.parentElement.parentElement;
			if (card.classList.contains('gr-ws-card') || !card.querySelector('img') || card.querySelectorAll('a[href*="/filedetails"]').length > 3) continue;
			hook(card, 'gr-ws-card');
		}
	}

	// the market: item cards with a frame and a light in the color of the item's rarity
	function hookMarket(ct) {
		for (const w of ct.querySelectorAll('.recharts-wrapper:not(.gr-mk-one)')) if (w.querySelectorAll('.recharts-line-curve').length === 1) addCls(w, 'gr-mk-one');
		for (const a of ct.querySelectorAll(CARD + ':not(.gr-mk-link)')) {
			const card = a.firstElementChild;
			if (!card || !a.querySelector('span') || card.getBoundingClientRect().width < 120) continue; // (the link itself has no box)
			const frame = [...a.querySelectorAll('div')].find(d => !d.childElementCount && getComputedStyle(d).position === 'absolute' && getComputedStyle(d).backgroundImage.includes('gradient'));
			addCls(a, 'gr-mk-link');
			hook(card, 'gr-mk-card');
			if (!frame) continue;
			const cs = getComputedStyle(frame), c = parse(cs.borderTopColor) || parse((cs.backgroundImage.match(/rgba?\([^)]+\)/) || [])[0]);
			addCls(frame, 'gr-mk-frame');
			frame.dataset[DONE] = '1';
			if (c && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 24) card.style.setProperty('--gr-rarity', `rgb(${c.r}, ${c.g}, ${c.b})`);
		}
	}

	// Labels Valve wrote in capitals on its older pages ("POPULAR DISCUSSIONS"). Nothing
	// there is React, so the text itself is changed.
	const LABELS = ['.group_content_header', '.rightbox_content_header', '.discussions_forumlist_header > div', '.rightbox_list_header > div', '.mainSectionHeader', '.joinchat_label', '.blotter_appselect_activeoption', '.forum_newtopic_header', '.membercount .label', '.group_content_header_viewmore a', '.discussions_view_more_link a'].join(',');
	function hookLabels() {
		if (location.hostname !== 'steamcommunity.com') return;
		// (a break between two words that fit in one line)
		for (const br of document.querySelectorAll('.giantNumberSubhead br')) br.replaceWith(' ');
		for (const el of document.querySelectorAll(LABELS)) {
			for (const n of el.childNodes) {
				if (n.nodeType !== 3 || !/\p{Lu}{3}/u.test(n.data)) continue;
				// "ABOUT Steam Universe", "À PROPOS DE Steam Universe": only the words before the name
				const next = n.data === n.data.toUpperCase() ? plainCase(n.data) : n.data.replace(/^(\s*)(À PROPOS DE|\p{Lu}+)(?=\s)/u, (_, s, w) => s + w[0] + w.slice(1).toLowerCase());
				if (next !== n.data) n.data = next;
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
