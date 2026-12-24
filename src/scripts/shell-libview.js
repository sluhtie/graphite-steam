	/* --- Library views ---------------------------------------------------------------------
	 * Option "Library view" (Graphite 2.0): Library in the rail opens a page of
	 * its own over the content area instead of Steam's game list and collections:
	 * - Split (default): a slim, searchable list on the left, a large preview of
	 *   the selected game on the right (art, Play, playtime, friends playing it,
	 *   its collections). Arrow keys move through the list, Enter opens the game.
	 * - Grid: every cover at a glance, Play and playtime on hover.
	 * - Rows: one row per collection, like a streaming app; a search or a filter
	 *   turns it into one grid of results.
	 * - Steam: Steam's own library view.
	 * All three share search, filters (all, installed, every collection, games in
	 * no collection, tools) and the sort order, remembered across restarts, and a
	 * "+" to add a game (add-game.js). The filters are behind one button; the one
	 * that is set stands next to the number of games, a click on it removes it.
	 * Clicking a game opens Steam's real game page, which then takes the full
	 * width (Steam's game list is hidden).
	 * Collection links (/library/collection/<id>) open the view filtered.
	 * (Included into shell.js after shell-home.js: uses its helpers.)
	 */
	const LIB_STYLES = ['Split', 'Grid', 'Rows', 'Steam'];
	let libStyle = null; // until Millennium says which one is set
	const LS = texts(catalogs, language, 'library');
	const SORTS = [['recent', LS.sRecent], ['name', LS.sName], ['playtime', LS.sPlaytime], ['size', LS.sSize]];
	const libState = Object.assign({ filter: 'all', sort: 'recent' }, pref('lib', {}));
	const saveLib = () => savePref('lib', { filter: libState.filter, sort: libState.sort });
	let libQuery = '';
	let libRouteFilter = null; // a collection opened through /library/collection/<id>
	let libSel = 0;
	// The filter for a collection opened by link or from Steam's View menu;
	// what has none here (Steam's soundtracks ...) stays Steam's own page
	const routeFilter = r => {
		const m = r.match(/^\/library\/collection\/([^/]+)/);
		const id = m ? decodeURIComponent(m[1]) : '';
		if (id === 'uncategorized') return id;
		return id === 'hidden' || (id && userColls().some(c => c.m_strId === id)) ? 'c:' + id : null;
	};
	const isLibRoute = r => r === '/library/collections' || !!routeFilter(r);
	const libNew = () => !!libStyle && libStyle !== 'Steam';

	// data
	const userColls = () => {
		try { return [...W.collectionStore.userCollections].filter(c => c && c.m_strId !== 'uncategorized' && c.m_strId !== 'hidden' && !/^type-/.test(c.m_strId)); } catch (e) { return []; }
	};
	const collName = c => c.displayName || c.m_strName || c.m_strId;
	const collIds = new WeakMap();
	const collHas = (c, id) => {
		if (c.m_setApps && typeof c.m_setApps.has === 'function') return c.m_setApps.has(id);
		let s = collIds.get(c);
		if (!s) { s = new Set((c.allApps || c.m_rgApps || []).map(a => (typeof a === 'number' ? a : a.appid))); collIds.set(c, s); }
		return s.has(id);
	};
	const nameOf = a => String(a.sort_as || a.display_name || '').toLowerCase();
	const byName = (a, b) => nameOf(a).localeCompare(nameOf(b));
	const sizeOf = a => (a.installed ? Number(a.size_on_disk) || 0 : 0);
	const sortGames = (list, s) => list.slice().sort(
		s === 'name' ? byName
			: s === 'playtime' ? (a, b) => (b.minutes_playtime_forever || 0) - (a.minutes_playtime_forever || 0) || byName(a, b)
				: s === 'size' ? (a, b) => sizeOf(b) - sizeOf(a) || byName(a, b)
					: (a, b) => (b.rt_last_time_played || 0) - (a.rt_last_time_played || 0) || byName(a, b));
	// (a collection that has been deleted since then counts as "all")
	const libFilter = () => {
		const f = libRouteFilter || libState.filter;
		return !f.startsWith('c:') || f === 'c:hidden' || userColls().some(c => 'c:' + c.m_strId === f) ? f : 'all';
	};
	// the games a filter shows; tools only on their own or in a collection
	const gamesIn = f => {
		if (f === 'installed') return games().filter(a => a.installed);
		if (f === 'tools') return toolApps();
		if (f === 'c:hidden') return hiddenApps(); // View > Hidden Games
		if (f === 'uncategorized') { const colls = userColls(); return games().filter(a => !colls.some(c => collHas(c, a.appid))); }
		if (f.startsWith('c:')) { const c = userColls().find(x => x.m_strId === f.slice(2)); return c ? [...games(), ...toolApps()].filter(a => collHas(c, a.appid)) : games(); }
		return games();
	};
	const libList = () => {
		const q = libQuery.trim().toLowerCase();
		// a search in "All" finds tools too, as in Steam
		let list = q && libFilter() === 'all' ? [...games(), ...toolApps()] : gamesIn(libFilter());
		if (q) list = list.filter(a => String(a.display_name || '').toLowerCase().includes(q));
		return sortGames(list, libState.sort);
	};
	const filterLabel = f => {
		if (f === 'installed' || f === 'uncategorized' || f === 'tools') return LS[f];
		if (f === 'c:hidden') { try { return collName(W.collectionStore.GetCollection('hidden')); } catch (e) { return ''; } }
		if (f.startsWith('c:')) { const c = userColls().find(x => x.m_strId === f.slice(2)); return c ? collName(c) : ''; }
		return LS.all;
	};
	const bytes = n => {
		n = Number(n) || 0;
		if (!n) return '';
		let i = 0;
		while (n >= 1024 && i < 4) { n /= 1024; i++; }
		return decimal(n, n >= 100 || i < 2 ? 0 : 1) + ' ' + T.units[i];
	};
	const friendsIn = id => {
		try {
			return friendStore().all_friends.filter(f => f.persona && f.persona.m_unGamePlayedAppID === id).map(friendView);
		} catch (e) { return []; }
	};
	// More about a game from Steam's app details store (what its game page uses):
	// asked once per game when it is selected, then read from Steam's cache.
	const detailState = new Map();
	const ADS = () => W.appDetailsStore;
	const loadDetails = id => {
		if (!id || detailState.has(id) || !ADS()) return;
		detailState.set(id, 'loading');
		const calls = ['RequestAppDetails', 'RequestAchievements', 'RequestDescriptionsData', 'RequestAssociationData']
			.map(m => { try { return Promise.resolve(ADS()[m](id)).catch(() => 0); } catch (e) { return Promise.resolve(0); } });
		Promise.race([Promise.all(calls), new Promise(r => setTimeout(r, 4000))]).then(() => {
			detailState.set(id, 'done');
			keys.preview = '';
			if (!lib.hidden) paintLib();
		});
	};
	// Achievements (and live updates) come in once something registers for the
	// game, as Steam's own game page does: the selected game is registered,
	// the previous one released.
	let detailHandle = null;
	let detailFor = 0;
	const watchDetails = id => {
		if (id === detailFor) return;
		if (detailHandle) { try { detailHandle.unregister(); } catch (e) { /* gone */ } detailHandle = null; }
		detailFor = id;
		if (!id || !ADS() || typeof ADS().RegisterForAppData !== 'function') return;
		try { detailHandle = ADS().RegisterForAppData(id, () => { keys.preview = ''; if (!lib.hidden) paintLib(); }); } catch (e) { detailHandle = null; }
	};
	cleanup.push(() => watchDetails(0));
	const detailsOf = id => {
		const g = m => { try { return (ADS() && ADS()[m](id)) || null; } catch (e) { return null; } };
		return { app: g('GetAppDetails'), ach: g('GetAchievements'), desc: g('GetDescriptions'), assoc: g('GetAssociations') };
	};
	const dateOf = ts => { try { return ts ? new Date(ts * 1000).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : ''; } catch (e) { return ''; } };
	const metaOf = a => (!a.installed ? LS.notInstalled : a.rt_last_time_played ? ago(a.rt_last_time_played) : LS.never)
		+ (a.minutes_playtime_forever ? ' · ' + hours(a.minutes_playtime_forever) : '');

	// pieces
	const DL_SVG = svg(I.downloads, 2);
	const playBtn = (a, cls) => `<button type="button" class="${cls}" data-act="play" data-id="${a.appid}">${a.installed ? PLAY_SVG : DL_SVG}${esc(a.installed ? T.play : LS.install)}</button>`;
	const tools = () => `<div class="gr-lib-tools">
		<div class="gr-lib-top"><label class="gr-lib-search">${svg(I.search)}<input type="text" spellcheck="false" autocomplete="off" aria-label="${esc(LS.search)}" placeholder="${esc(LS.search)}"></label>
			<div class="gr-lib-drop"><button type="button" class="gr-lib-filter" data-act="filtermenu" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(LS.filters)}" title="${esc(LS.filters)}">${svg(I.filter, 2)}<span>${esc(LS.filters)}</span></button><div class="gr-lib-menu gr-lib-filters" role="menu" hidden></div></div>
			<button type="button" class="gr-add">${svg(I.plus, 2)}</button></div>
		<div class="gr-lib-sortrow"><div class="gr-lib-state"><button type="button" class="gr-lib-chip gr-lib-set gr-on" data-act="filter" data-f="all" title="${esc(LS.clearFilter)}" hidden></button><span class="gr-lib-count"></span></div>
			<div class="gr-lib-drop"><button type="button" class="gr-lib-sort" data-act="sortmenu" aria-haspopup="menu" aria-expanded="false"></button><div class="gr-lib-menu" role="menu" hidden></div></div></div>
	</div>`;
	const menuRow = (on, attrs, inner) => `<button type="button" role="menuitemradio" aria-checked="${on}"${on ? ' class="gr-on"' : ''} ${attrs}>${inner}</button>`;
	const filtersHtml = () => {
		const f = libFilter();
		const total = games().length;
		// all and installed always, the rest only with something in it (or while
		// it is open), "uncategorized" only next to games that are in a collection
		const rows = keys => keys.map(k => [k, filterLabel(k), gamesIn(k).length])
			.filter(([k, , n]) => k === 'all' || k === 'installed' || k === f || (n && !(k === 'uncategorized' && n === total)))
			.map(([k, label, n]) => menuRow(k === f, `data-act="filter" data-f="${esc(k)}"`, `<span>${esc(label)}</span><small>${n.toLocaleString(locale)}</small>`)).join('');
		const colls = rows(userColls().map(c => 'c:' + c.m_strId));
		return [rows(['all', 'installed']), colls && `<b>${esc(LS.collections)}</b>${colls}`, rows(['uncategorized', 'tools', ...(f === 'c:hidden' ? [f] : [])])].filter(Boolean).join('<hr>');
	};
	const sortsHtml = () => SORTS.map(([k, label]) => menuRow(k === libState.sort, `data-act="sort" data-s="${k}"`, esc(label))).join('');
	const rowHtml = a => `<button type="button" class="gr-lib-row${a.appid === libSel ? ' gr-on' : ''}${a.installed ? '' : ' gr-off'}" data-act="select" data-id="${a.appid}" role="option" aria-selected="${a.appid === libSel}">`
		+ `<img alt="" loading="lazy" ${iconAttrs(a)}><span><b>${esc(a.display_name)}</b><small>${esc(metaOf(a))}</small></span></button>`;
	// the cover opens the game page, the button on it (shown on hover) plays
	const coverHtml = a => `<div class="gr-lib-cover${a.installed ? '' : ' gr-off'}">`
		+ `<div class="gr-lib-coverart" role="button" tabindex="0" data-act="app" data-id="${a.appid}" title="${esc(a.display_name)}">`
		+ `<span class="gr-hm-cap-art" data-name="${esc(a.display_name)}"><img alt="" loading="lazy" ${artAttrs(a, 'capsule')}></span>`
		+ `<button type="button" class="gr-lib-coverplay" data-act="play" data-id="${a.appid}" aria-label="${esc(a.installed ? T.play : LS.install)}" title="${esc(a.installed ? T.play : LS.install)}">${a.installed ? PLAY_SVG : DL_SVG}</button></div>`
		+ `<b>${esc(a.display_name)}</b><small>${esc(metaOf(a))}</small></div>`;
	const tileHtml = a => `<button type="button" class="gr-lib-tile${a.installed ? '' : ' gr-off'}" data-act="app" data-id="${a.appid}" title="${esc(a.display_name)}">`
		+ `<span class="gr-hm-tile-art" data-name="${esc(a.display_name)}"><img alt="" loading="lazy" ${artAttrs(a, 'header')}></span><b>${esc(a.display_name)}</b></button>`;
	const fact = (label, value) => (value ? `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>` : '');
	const previewHtml = a => {
		if (!a) return `<p class="gr-hm-muted gr-lib-none">${esc(LS.nothing)}</p>`;
		const d = detailsOf(a.appid);
		const played = a.rt_last_time_played ? T.lastPlayed + ' ' + ago(a.rt_last_time_played) : LS.never;
		const total = a.minutes_playtime_forever ? hours(a.minutes_playtime_forever) + ' ' + T.total : '';
		const snippet = d.desc && d.desc.strSnippet;
		const colls = userColls().filter(c => collHas(c, a.appid));
		const fr = friendsIn(a.appid);
		// achievements: progress, the latest ones unlocked, the most common one still to get
		const ach = d.ach;
		let achCard = '';
		if (ach && ach.nTotal) {
			const pct = Math.round((ach.nAchieved / ach.nTotal) * 100);
			const done = [...(ach.vecHighlight || [])].filter(x => x.bAchieved).sort((x, y) => (y.rtUnlocked || 0) - (x.rtUnlocked || 0)).slice(0, 6);
			const next = [...(ach.vecUnachieved || [])].sort((x, y) => (y.flAchieved || 0) - (x.flAchieved || 0))[0];
			achCard = `<h2>${esc(LS.achievements)}<span>${ach.nAchieved} / ${ach.nTotal}</span></h2>`
				+ `<div class="gr-lib-progress"><span class="gr-hm-bar"><i style="width:${pct}%"></i></span><b>${esc(percent(pct))}</b></div>`
				+ (done.length ? `<small class="gr-hm-sub">${esc(LS.latest)}</small><div class="gr-lib-achs">${done.map(x => `<img src="${esc(x.strImage)}" alt="" title="${esc(x.strName + (x.strDescription ? ' – ' + x.strDescription : ''))}">`).join('')}</div>` : '')
				+ (next ? `<small class="gr-hm-sub">${esc(LS.nextUp)}</small><div class="gr-lib-next"><img src="${esc(next.strImage)}" alt=""><span><b>${esc(next.strName)}</b>${next.strDescription ? `<small>${esc(next.strDescription)}</small>` : ''}`
					+ `<small>${esc(LS.ofPlayers.replace('{percent}', percent(next.flAchieved, 1)))}</small></span></div>` : ach.nAchieved >= ach.nTotal ? `<p class="gr-hm-muted">${esc(LS.allDone)}</p>` : '');
		} else achCard = `<h2>${esc(LS.achievements)}</h2><p class="gr-hm-muted">${esc(detailState.get(a.appid) === 'loading' ? '…' : LS.noAch)}</p>`;
		// on this PC
		const app = d.app;
		const size = a.installed ? bytes((app && app.lDiskUsageBytes) || a.size_on_disk) : '';
		const cloud = app ? (app.bCloudAvailable ? (app.bCloudEnabledForApp && app.bCloudEnabledForAccount ? LS.cloudOn : LS.cloudOff) : LS.cloudNone) : '';
		// about
		const as = d.assoc || {};
		const names = l => (l || []).map(x => esc(x.strName)).join(', ');
		const review = a.review_score_with_bombs ? `${esc(LS.reviewCat[a.review_score_with_bombs] || '')}${a.review_percentage_with_bombs ? ' · ' + esc(percent(a.review_percentage_with_bombs)) : ''}` : '';
		const deck = a.app_type === 1073741824 ? '' : esc(LS.deckCat[a.steam_deck_compat_category || 0] || '');
		const facts = fact(LS.developer, names(as.rgDevelopers)) + fact(LS.publisher, names(as.rgPublishers)) + fact(LS.series, names(as.rgFranchises))
			+ fact(LS.reviews, review) + fact(LS.deck, deck) + fact(LS.metacritic, a.metacritic_score ? String(a.metacritic_score) : '');
		return `<div class="gr-lib-hero"><img class="gr-hm-art" alt="" ${artAttrs(a, 'hero')}>`
			+ `<div class="gr-lib-herobody"><img class="gr-continue-logo" alt="" data-name="${esc(a.display_name)}" ${artAttrs(a, 'logo')}>`
			+ (snippet ? `<p class="gr-lib-snippet">${esc(snippet)}</p>` : '')
			+ `<span class="gr-continue-meta">${esc([played, total].filter(Boolean).join(' · '))}</span>`
			+ `<div class="gr-continue-actions">${playBtn(a, 'gr-continue-play')}<button type="button" class="gr-continue-open" data-act="app" data-id="${a.appid}">${esc(T.gamePage)}</button>`
			+ (a.app_type === 1073741824 ? '' : `<button type="button" class="gr-continue-open" data-act="store" data-id="${a.appid}">${esc(LS.store)}</button>`) + '</div></div></div>'
			+ '<div class="gr-lib-cards">'
			+ `<section class="gr-hm-card gr-lib-ach">${achCard}</section>`
			+ `<section class="gr-hm-card"><h2>${esc(LS.playtime)}</h2><strong class="gr-lib-big">${esc(hours(a.minutes_playtime_forever) || '0 ' + T.h)}</strong>`
			+ `<dl class="gr-lib-facts">${fact(LS.twoWeeks, esc(hours(a.minutes_playtime_last_two_weeks) || '0 ' + T.h))}${fact(LS.lastPlayedOn, esc(a.rt_last_time_played ? dateOf(a.rt_last_time_played) : LS.never))}${fact(LS.since, esc(dateOf((app && app.rtPurchased) || a.rt_purchased_time)))}</dl></section>`
			+ `<section class="gr-hm-card"><h2>${esc(LS.status)}</h2><strong class="gr-lib-big">${esc(size || (a.installed ? LS.isInstalled : LS.notInstalled))}</strong>`
			+ `<dl class="gr-lib-facts">${fact(LS.dlc, app && app.lDlcUsageBytes ? esc(bytes(app.lDlcUsageBytes)) : '')}${fact(LS.updated, a.installed && app && app.rtLastUpdated ? esc(dateOf(app.rtLastUpdated)) : '')}${fact(LS.cloud, esc(cloud))}</dl></section>`
			+ (facts ? `<section class="gr-hm-card gr-lib-about"><h2>${esc(LS.about)}</h2><dl class="gr-lib-facts gr-lib-facts2">${facts}</dl></section>` : '')
			+ `<section class="gr-hm-card"><h2>${esc(LS.friendsNow)}${fr.length ? `<span>${fr.length}</span>` : ''}</h2>`
			+ (fr.length ? `<div class="gr-hm-list">${fr.slice(0, 3).map(v => `<button type="button" class="gr-hm-friend" data-act="chat" data-id="${v.id}">${avatarHtml(v, 28)}<span><b>${esc(v.name)}</b></span></button>`).join('')}</div>` : `<p class="gr-hm-muted">${esc(LS.nobody)}</p>`)
			+ `<small class="gr-hm-sub">${esc(LS.collections)}</small>`
			+ (colls.length ? `<div class="gr-lib-tags">${colls.map(c => `<button type="button" class="gr-lib-chip" data-act="filter" data-f="c:${esc(c.m_strId)}">${esc(collName(c))}</button>`).join('')}</div>` : `<p class="gr-hm-muted">${esc(LS.noColl)}</p>`)
			+ '</section></div>';
	};
	const rowsHtml = () => {
		const g = games();
		const rows = [];
		const recent = sortGames(g.filter(a => a.rt_last_time_played), 'recent').slice(0, 24);
		if (recent.length) rows.push([null, LS.recent, recent]);
		rows.push(['installed', LS.installed, sortGames(g.filter(a => a.installed), libState.sort)]);
		for (const c of userColls()) {
			const l = sortGames(gamesIn('c:' + c.m_strId), libState.sort);
			if (l.length) rows.push(['c:' + c.m_strId, collName(c), l]);
		}
		rows.push(['all', LS.allGames, sortGames(g, libState.sort)]);
		return rows.filter(r => r[2].length).map(([key, title, list]) => `<section class="gr-lib-shelf">`
			+ `<header><h2>${esc(title)}<small>${list.length}</small></h2>`
			+ (key && key !== 'all' && list.length > 24 ? `<button type="button" class="gr-lib-more" data-act="filter" data-f="${esc(key)}">${esc(LS.seeAll)}</button>` : '')
			+ `<button type="button" class="gr-lib-arrow" data-act="scroll" data-dir="-1" aria-label="${esc(LS.prev)}">${svg('m15 18-6-6 6-6')}</button>`
			+ `<button type="button" class="gr-lib-arrow" data-act="scroll" data-dir="1" aria-label="${esc(LS.next)}">${svg('m9 18 6-6-6-6')}</button></header>`
			+ `<div class="gr-lib-strip">${list.slice(0, 24).map(tileHtml).join('')}</div></section>`).join('');
	};

	// the page
	const lib = el('div', 'gr-lib');
	lib.hidden = true;
	lib.addEventListener('error', onArtError, true);
	cleanup.push(() => lib.remove());
	let libBuilt = '';
	const keys = { chips: '', list: '', preview: '' };
	const splitBar = resizeHandle('split', () => qs('.gr-lib-side', lib));
	const buildLib = () => {
		if (libBuilt === libStyle) return;
		libBuilt = libStyle;
		keys.chips = keys.list = keys.preview = '';
		lib.className = 'gr-lib gr-lib-' + libStyle.toLowerCase();
		lib.innerHTML = libStyle === 'Split'
			? `<aside class="gr-lib-side">${tools()}<div class="gr-lib-list" role="listbox"></div></aside><section class="gr-lib-preview"></section>`
			: `<div class="gr-lib-in">${tools()}<div class="gr-lib-body"></div></div>`;
		if (libStyle === 'Split') qs('.gr-lib-side', lib).append(splitBar);
		bindAddGame(qs('.gr-add', lib));
		const input = qs('.gr-lib-search input', lib);
		input.value = libQuery;
		input.addEventListener('input', () => { libQuery = input.value; paintLib(); });
	};
	// the button (accent while a filter is set), the filter itself, an open list of them
	const paintFilter = () => {
		const f = libFilter(), btn = qs('.gr-lib-filter', lib), set = qs('.gr-lib-set', lib), m = btn.nextElementSibling;
		btn.classList.toggle('gr-on', f !== 'all');
		set.hidden = f === 'all';
		set.innerHTML = f === 'all' ? '' : `<span>${esc(filterLabel(f))}</span>${svg(I.close, 2)}`;
		if (m.hidden) return;
		const at = m.contains(document.activeElement) && document.activeElement.dataset.f;
		m.innerHTML = filtersHtml();
		if (at) { const row = [...m.querySelectorAll('button')].find(b => b.dataset.f === at); if (row) row.focus(); }
	};
	const paintLib = () => {
		const list = libList();
		if (!list.some(a => a.appid === libSel)) libSel = list.length ? list[0].appid : 0;
		const chipKey = [libFilter(), games().length, gamesIn('installed').length, toolApps().length, userColls().map(c => [c.m_strId, collName(c), c.m_setApps ? c.m_setApps.size : ''].join(':')).join(',')].join('|');
		if (chipKey !== keys.chips) { keys.chips = chipKey; paintFilter(); }
		qs('.gr-lib-count', lib).textContent = libFilter() === 'tools' ? list.length.toLocaleString(locale) : countText(LS.games, list.length, locale);
		const sb = qs('.gr-lib-sort', lib);
		const sl = (SORTS.find(s => s[0] === libState.sort) || SORTS[0])[1];
		if (sb.dataset.s !== libState.sort) { sb.dataset.s = libState.sort; sb.innerHTML = `${esc(sl)}${svg(I.chevron, 2.2)}`; }
		const sig = list.map(a => [a.appid, a.installed ? 1 : 0, a.rt_last_time_played || 0, a.minutes_playtime_forever || 0].join(':')).join(',');
		const rowsMode = libStyle === 'Rows' && libFilter() === 'all' && !libQuery.trim();
		// the rows also show collections and the tools in them
		const rowsKey = rowsMode ? chipKey + '|' + toolApps().map(a => a.appid + ':' + (a.installed ? 1 : 0)).join(',') : '';
		const listKey = [libStyle, rowsMode, libState.sort, sig, rowsKey].join('|');
		if (libStyle === 'Split') {
			const box = qs('.gr-lib-list', lib);
			if (listKey !== keys.list) {
				keys.list = listKey;
				const top = box.scrollTop;
				box.innerHTML = list.length ? list.map(rowHtml).join('') : `<p class="gr-hm-muted gr-lib-none">${esc(LS.nothing)}</p>`;
				box.scrollTop = top;
			}
			for (const r of box.querySelectorAll('.gr-lib-row')) { const on = Number(r.dataset.id) === libSel; r.classList.toggle('gr-on', on); r.setAttribute('aria-selected', String(on)); }
			const a = list.find(x => x.appid === libSel) || null;
			if (a) loadDetails(a.appid);
			watchDetails(a ? a.appid : 0);
			const fr = a ? friendsIn(a.appid).map(v => v.id + v.avatar).join(',') : '';
			const pKey = a ? [a.appid, a.installed ? 1 : 0, a.rt_last_time_played, a.minutes_playtime_forever, a.minutes_playtime_last_two_weeks, a.size_on_disk, fr, userColls().filter(c => collHas(c, a.appid)).map(c => c.m_strId).join(','), detailState.get(a.appid), (() => { const x = detailsOf(a.appid).ach; return x ? x.nAchieved + '/' + x.nTotal : ''; })(), new Date().getHours()].join('|') : 'none';
			if (pKey !== keys.preview) { keys.preview = pKey; qs('.gr-lib-preview', lib).innerHTML = previewHtml(a); }
		} else if (listKey !== keys.list) {
			keys.list = listKey;
			const body = qs('.gr-lib-body', lib);
			const top = body.scrollTop;
			body.innerHTML = rowsMode ? rowsHtml() : list.length ? `<div class="gr-lib-covers">${list.map(coverHtml).join('')}</div>` : `<p class="gr-hm-muted gr-lib-none">${esc(LS.nothing)}</p>`;
			body.scrollTop = top;
		}
	};
	const setFilter = f => {
		if (f === 'c:hidden') return; // only while it is open, never remembered
		libState.filter = f;
		saveLib();
		if (libRouteFilter) { libRouteFilter = null; if (route().startsWith('/library/collection/')) go('/library/collections'); }
		paintLib();
		try { update(); } catch (e) { /* crumb follows with the next update */ }
	};
	// the lists under "Filters" and the sort order, one at a time
	const openMenu = () => qs('.gr-lib-menu:not([hidden])', lib);
	const closeMenu = back => {
		const m = openMenu();
		if (!m) return;
		m.hidden = true;
		m.previousElementSibling.setAttribute('aria-expanded', 'false');
		if (back) m.previousElementSibling.focus();
	};
	const toggleMenu = (btn, html, byKey) => {
		const m = btn.nextElementSibling, was = !m.hidden;
		closeMenu();
		if (was) return;
		m.innerHTML = html;
		m.hidden = false;
		btn.setAttribute('aria-expanded', 'true');
		// in a narrow window it moves to the left as far as it has to
		m.style.left = '';
		const over = m.getBoundingClientRect().right + 12 - lib.getBoundingClientRect().right;
		if (over > 0) m.style.left = -over + 'px';
		const on = qs('.gr-on', m);
		if (on) on.scrollIntoView({ block: 'nearest' });
		if (byKey) (on || qs('button', m)).focus();
	};
	const onLibPointer = e => { if (!(e.target.closest && e.target.closest('.gr-lib-drop'))) closeMenu(); };
	window.addEventListener('pointerdown', onLibPointer, true);
	cleanup.push(() => window.removeEventListener('pointerdown', onLibPointer, true));
	lib.addEventListener('click', e => {
		const t = e.target.closest('[data-act]');
		if (!t || !lib.contains(t)) return;
		const id = Number(t.dataset.id);
		const act = t.dataset.act;
		if (act === 'filtermenu' || act === 'sortmenu') { toggleMenu(t, act === 'filtermenu' ? filtersHtml() : sortsHtml(), !e.detail); return; }
		// (picked with the keyboard: that goes back to the button)
		closeMenu(!e.detail && !!t.closest('.gr-lib-menu'));
		if (act === 'select') { libSel = id; paintLib(); }
		else if (act === 'app') go('/library/app/' + id);
		else if (act === 'play') playApp(id);
		else if (act === 'store') openWeb('https://store.steampowered.com/app/' + id + '/');
		else if (act === 'chat') { if (dockMode === 'mini') setDock('open'); openChat(id); }
		else if (act === 'filter') setFilter(t.dataset.f);
		else if (act === 'sort') { libState.sort = t.dataset.s; saveLib(); paintLib(); }
		else if (act === 'scroll') {
			const strip = t.closest('.gr-lib-shelf').querySelector('.gr-lib-strip');
			strip.scrollBy({ left: Number(t.dataset.dir) * strip.clientWidth * 0.85, behavior: 'smooth' });
		}
	});
	// right-click on a game (row, cover, tile, play button): Steam's own game menu
	lib.addEventListener('contextmenu', e => {
		const t = e.target.closest('[data-id][data-act]');
		if (!t || !lib.contains(t) || !/^(select|app|play|store)$/.test(t.dataset.act)) return;
		if (gameMenu(e, Number(t.dataset.id))) closeMenu();
	});
	lib.addEventListener('dblclick', e => {
		const row = e.target.closest('.gr-lib-row');
		if (row) go('/library/app/' + row.dataset.id);
	});
	// Split: arrow keys move through the list, Enter opens the game, Escape clears the search.
	// In an open menu they move through that, Escape and Tab close it.
	const onLibKey = e => {
		if (lib.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
		const m = openMenu();
		if (m && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
		if (m && m.parentElement.contains(e.target)) {
			if (e.key === 'Tab') { closeMenu(true); return; } // goes on from the button
			const rows = [...m.querySelectorAll('button')], i = rows.indexOf(e.target);
			const n = { ArrowDown: i + 1, ArrowUp: i < 0 ? -1 : i - 1, Home: 0, End: -1 }[e.key];
			if (n !== undefined) { e.preventDefault(); rows.at(n % rows.length).focus(); }
			return;
		}
		const inSearch = e.target && e.target.closest && e.target.closest('.gr-lib-search');
		if (e.key === 'Escape' && inSearch && libQuery) { e.target.value = ''; libQuery = ''; paintLib(); return; }
		const cover = e.key === 'Enter' && e.target && e.target.closest && e.target.closest('.gr-lib-coverart');
		if (cover && !e.target.closest('.gr-lib-coverplay')) { e.preventDefault(); go('/library/app/' + cover.dataset.id); return; }
		if (libStyle !== 'Split') return;
		if (e.target && e.target.closest && e.target.closest('input, textarea') && !inSearch) return;
		if (!lib.contains(document.activeElement) && document.activeElement !== document.body) return;
		const list = libList();
		const i = list.findIndex(a => a.appid === libSel);
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const n = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
			if (!n) return;
			libSel = n.appid;
			paintLib();
			const row = qs(`.gr-lib-row[data-id="${n.appid}"]`, lib);
			if (row) row.scrollIntoView({ block: 'nearest' });
		} else if (e.key === 'Enter' && libSel && (inSearch || !e.target.closest('button') || e.target.closest('.gr-lib-row'))) {
			e.preventDefault();
			go('/library/app/' + libSel);
		}
	};
	window.addEventListener('keydown', onLibKey, true);
	cleanup.push(() => window.removeEventListener('keydown', onLibKey, true));

	// shown on Steam's collections pages; Steam's game list is hidden in these views
	function renderLib(r) {
		document.documentElement.classList.toggle('gr-lib-new', libNew());
		libRouteFilter = routeFilter(r);
		const on = libNew() && isLibRoute(r) && !themePage.isOpen();
		if (!on) { lib.hidden = true; closeMenu(); watchDetails(0); return; }
		if (!lib.isConnected) document.body.append(lib);
		buildLib();
		const wasHidden = lib.hidden;
		lib.hidden = false;
		paintLib();
		if (wasHidden && libStyle === 'Split') { const row = qs('.gr-lib-row.gr-on', lib); if (row) row.scrollIntoView({ block: 'nearest' }); }
	}
	// the title bar's "where you are": the filter shown
	const libCrumb = r => (libNew() && isLibRoute(r) ? (libFilter() === 'all' ? '' : filterLabel(libFilter())) : '');
	const setLibStyle = v => {
		libStyle = LIB_STYLES.includes(v) ? v : 'Split';
		try { update(); } catch (e) { /* the regular update picks it up */ }
	};
	const onLibCondition = e => { if (e.detail && e.detail.name === 'Library view') setLibStyle(e.detail.value); };
	window.addEventListener('graphite-condition', onLibCondition);
	cleanup.push(() => { window.removeEventListener('graphite-condition', onLibCondition); document.documentElement.classList.remove('gr-lib-new'); });
	(async () => {
		let v = null;
		try {
			const r = await W.Millennium.callServerMethod('core', 'Core_GetBackendConfig', []);
			const cfg = typeof r === 'string' ? JSON.parse(r) : r;
			const themes = (cfg && cfg.themes) || {};
			const set = themes.conditions && themes.conditions[themes.activeTheme];
			v = set && set['Library view'];
		} catch (e) { /* default */ }
		setLibStyle(v || 'Split');
	})();
