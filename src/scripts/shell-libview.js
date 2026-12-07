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
	 * All three share search, filters (all, installed, every collection) and the
	 * sort order, remembered across restarts. Clicking a game opens Steam's real
	 * game page, which then takes the full width (Steam's game list is hidden).
	 * Collection links (/library/collection/<id>) open the view filtered.
	 * (Included into shell.js after shell-home.js: uses its helpers.)
	 */
	const LIB_STYLES = ['Split', 'Grid', 'Rows', 'Steam'];
	let libStyle = null; // until Millennium says which one is set
	const LS = translate(steamLang === 'german' ? {
		search: 'Bibliothek durchsuchen', all: 'Alle', installed: 'Installiert', notInstalled: 'Nicht installiert', never: 'Noch nie gespielt',
		games: n => n + (n === 1 ? ' Spiel' : ' Spiele'), sort: 'Sortieren', sRecent: 'Zuletzt gespielt', sName: 'Name', sPlaytime: 'Spielzeit', sSize: 'Größe',
		install: 'Installieren', store: 'Shop-Seite', playtime: 'Spielzeit', twoWeeks: 'Letzte zwei Wochen', status: 'Auf diesem PC',
		friendsNow: 'Freunde spielen gerade', nobody: 'Gerade spielt es niemand.', collections: 'Sammlungen', noColl: 'In keiner Sammlung.',
		recent: 'Kürzlich gespielt', allGames: 'Alle Spiele', seeAll: 'Alle anzeigen', nothing: 'Nichts gefunden.', prev: 'Zurück', next: 'Weiter',
		achievements: 'Erfolge', noAch: 'Keine Erfolge.', latest: 'Zuletzt freigeschaltet', nextUp: 'Als Nächstes', ofPlayers: p => p + ' % der Spieler haben ihn', allDone: 'Alle freigeschaltet.',
		lastPlayedOn: 'Zuletzt gespielt', since: 'In der Bibliothek seit', dlc: 'DLC', updated: 'Aktualisiert', cloud: 'Steam Cloud', cloudOn: 'An', cloudOff: 'Aus', cloudNone: 'Nicht unterstützt',
		about: 'Über das Spiel', developer: 'Entwickler', publisher: 'Publisher', series: 'Reihe', reviews: 'Bewertungen', deck: 'Steam Deck', metacritic: 'Metacritic',
		deckCat: ['Unbekannt', 'Nicht unterstützt', 'Spielbar', 'Verifiziert'],
		reviewCat: ['', 'Äußerst negativ', 'Sehr negativ', 'Negativ', 'Größtenteils negativ', 'Ausgeglichen', 'Größtenteils positiv', 'Positiv', 'Sehr positiv', 'Äußerst positiv'],
	} : {
		search: 'Search your library', all: 'All', installed: 'Installed', notInstalled: 'Not installed', never: 'Never played',
		games: n => n + (n === 1 ? ' game' : ' games'), sort: 'Sort', sRecent: 'Recently played', sName: 'Name', sPlaytime: 'Playtime', sSize: 'Size on disk',
		install: 'Install', store: 'Store page', playtime: 'Playtime', twoWeeks: 'Last two weeks', status: 'On this PC',
		friendsNow: 'Friends playing now', nobody: 'Nobody is playing it right now.', collections: 'Collections', noColl: 'Not in any collection.',
		recent: 'Recently played', allGames: 'All games', seeAll: 'See all', nothing: 'Nothing found.', prev: 'Back', next: 'More',
		achievements: 'Achievements', noAch: 'No achievements.', latest: 'Latest unlocked', nextUp: 'Next up', ofPlayers: p => p + ' % of players have it', allDone: 'All unlocked.',
		lastPlayedOn: 'Last played', since: 'In your library since', dlc: 'DLC', updated: 'Updated', cloud: 'Steam Cloud', cloudOn: 'On', cloudOff: 'Off', cloudNone: 'Not supported',
		about: 'About', developer: 'Developer', publisher: 'Publisher', series: 'Series', reviews: 'Reviews', deck: 'Steam Deck', metacritic: 'Metacritic',
		deckCat: ['Unknown', 'Unsupported', 'Playable', 'Verified'],
		reviewCat: ['', 'Overwhelmingly Negative', 'Very Negative', 'Negative', 'Mostly Negative', 'Mixed', 'Mostly Positive', 'Positive', 'Very Positive', 'Overwhelmingly Positive'],
	}, translations[language]?.library);
	const libraryFormats = translations[language]?.libraryFormats;
	if (libraryFormats) {
		const originalGames = LS.games, originalOfPlayers = LS.ofPlayers;
		LS.games = n => (n === 1 ? libraryFormats.game : libraryFormats.games)?.replace('{count}', n) ?? originalGames(n);
		LS.ofPlayers = p => libraryFormats.ofPlayers?.replace('{count}', p) ?? originalOfPlayers(p);
	}
	const SORTS = [['recent', LS.sRecent], ['name', LS.sName], ['playtime', LS.sPlaytime], ['size', LS.sSize]];
	const libState = Object.assign({ filter: 'all', sort: 'recent' }, pref('lib', {}));
	const saveLib = () => savePref('lib', { filter: libState.filter, sort: libState.sort });
	let libQuery = '';
	let libRouteFilter = null; // a collection opened through /library/collection/<id>
	let libSel = 0;
	const isLibRoute = r => r === '/library/collections' || r.startsWith('/library/collection/');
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
	const libFilter = () => libRouteFilter || libState.filter;
	const filterGames = (list, f) => {
		if (f === 'installed') return list.filter(a => a.installed);
		if (f.startsWith('c:')) { const c = userColls().find(x => x.m_strId === f.slice(2)); return c ? list.filter(a => collHas(c, a.appid)) : list; }
		return list;
	};
	const libList = () => {
		let list = filterGames(games(), libFilter());
		const q = libQuery.trim().toLowerCase();
		if (q) list = list.filter(a => String(a.display_name || '').toLowerCase().includes(q));
		return sortGames(list, libState.sort);
	};
	const filterLabel = f => {
		if (f === 'installed') return LS.installed;
		if (f.startsWith('c:')) { const c = userColls().find(x => x.m_strId === f.slice(2)); return c ? collName(c) : ''; }
		return LS.all;
	};
	const bytes = n => {
		n = Number(n) || 0;
		if (!n) return '';
		const u = ['B', 'KB', 'MB', 'GB', 'TB'];
		let i = 0;
		while (n >= 1024 && i < 4) { n /= 1024; i++; }
		return n.toFixed(n >= 100 || i < 2 ? 0 : 1).replace('.', language === 'german' || language === 'spanish' ? ',' : '.') + ' ' + u[i];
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
		<label class="gr-lib-search">${svg(I.search)}<input type="text" spellcheck="false" autocomplete="off" aria-label="${esc(LS.search)}" placeholder="${esc(LS.search)}"></label>
		<div class="gr-lib-chips"></div>
		<div class="gr-lib-sortrow"><span class="gr-lib-count"></span><div class="gr-lib-sortwrap"><button type="button" class="gr-lib-sort" data-act="sortmenu" aria-haspopup="menu"></button><div class="gr-lib-menu" role="menu" hidden></div></div></div>
	</div>`;
	const chipsHtml = () => {
		const g = games();
		const f = libFilter();
		const chips = [['all', LS.all, g.length], ['installed', LS.installed, g.filter(a => a.installed).length]]
			.concat(userColls().map(c => ['c:' + c.m_strId, collName(c), filterGames(g, 'c:' + c.m_strId).length]).filter(c => c[2]));
		return chips.map(([k, label, n]) => `<button type="button" class="gr-lib-chip${k === f ? ' gr-on' : ''}" data-act="filter" data-f="${esc(k)}">${esc(label)}<small>${n}</small></button>`).join('');
	};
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
				+ `<div class="gr-lib-progress"><span class="gr-hm-bar"><i style="width:${pct}%"></i></span><b>${pct} %</b></div>`
				+ (done.length ? `<small class="gr-hm-sub">${esc(LS.latest)}</small><div class="gr-lib-achs">${done.map(x => `<img src="${esc(x.strImage)}" alt="" title="${esc(x.strName + (x.strDescription ? ' – ' + x.strDescription : ''))}">`).join('')}</div>` : '')
				+ (next ? `<small class="gr-hm-sub">${esc(LS.nextUp)}</small><div class="gr-lib-next"><img src="${esc(next.strImage)}" alt=""><span><b>${esc(next.strName)}</b>${next.strDescription ? `<small>${esc(next.strDescription)}</small>` : ''}`
					+ `<small>${esc(LS.ofPlayers((Math.round(next.flAchieved * 10) / 10).toLocaleString(locale)))}</small></span></div>` : ach.nAchieved >= ach.nTotal ? `<p class="gr-hm-muted">${esc(LS.allDone)}</p>` : '');
		} else achCard = `<h2>${esc(LS.achievements)}</h2><p class="gr-hm-muted">${esc(detailState.get(a.appid) === 'loading' ? '…' : LS.noAch)}</p>`;
		// on this PC
		const app = d.app;
		const size = a.installed ? bytes((app && app.lDiskUsageBytes) || a.size_on_disk) : '';
		const cloud = app ? (app.bCloudAvailable ? (app.bCloudEnabledForApp && app.bCloudEnabledForAccount ? LS.cloudOn : LS.cloudOff) : LS.cloudNone) : '';
		// about
		const as = d.assoc || {};
		const names = l => (l || []).map(x => esc(x.strName)).join(', ');
		const review = a.review_score_with_bombs ? `${esc(LS.reviewCat[a.review_score_with_bombs] || '')}${a.review_percentage_with_bombs ? ' · ' + a.review_percentage_with_bombs + ' %' : ''}` : '';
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
			+ `<section class="gr-hm-card"><h2>${esc(LS.status)}</h2><strong class="gr-lib-big">${esc(size || (a.installed ? LS.installed : LS.notInstalled))}</strong>`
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
			const l = sortGames(filterGames(g, 'c:' + c.m_strId), libState.sort);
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
	const buildLib = () => {
		if (libBuilt === libStyle) return;
		libBuilt = libStyle;
		keys.chips = keys.list = keys.preview = '';
		lib.className = 'gr-lib gr-lib-' + libStyle.toLowerCase();
		lib.innerHTML = libStyle === 'Split'
			? `<aside class="gr-lib-side">${tools()}<div class="gr-lib-list" role="listbox"></div></aside><section class="gr-lib-preview"></section>`
			: `<div class="gr-lib-in">${tools()}<div class="gr-lib-body"></div></div>`;
		const input = qs('.gr-lib-search input', lib);
		input.value = libQuery;
		input.addEventListener('input', () => { libQuery = input.value; paintLib(); });
	};
	const paintLib = () => {
		const list = libList();
		if (!list.some(a => a.appid === libSel)) libSel = list.length ? list[0].appid : 0;
		const chipKey = libFilter() + '|' + games().length + '|' + userColls().map(c => c.m_strId + ':' + collName(c)).join(',');
		if (chipKey !== keys.chips) { keys.chips = chipKey; qs('.gr-lib-chips', lib).innerHTML = chipsHtml(); }
		qs('.gr-lib-count', lib).textContent = LS.games(list.length);
		const sb = qs('.gr-lib-sort', lib);
		const sl = (SORTS.find(s => s[0] === libState.sort) || SORTS[0])[1];
		if (sb.dataset.s !== libState.sort) { sb.dataset.s = libState.sort; sb.innerHTML = `${esc(sl)}${svg(I.chevron, 2.2)}`; }
		const sig = list.map(a => [a.appid, a.installed ? 1 : 0, a.rt_last_time_played || 0, a.minutes_playtime_forever || 0].join(':')).join(',');
		const rowsMode = libStyle === 'Rows' && libFilter() === 'all' && !libQuery.trim();
		const listKey = libStyle + '|' + rowsMode + '|' + libState.sort + '|' + sig;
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
		libState.filter = f;
		saveLib();
		if (libRouteFilter) { libRouteFilter = null; if (route().startsWith('/library/collection/')) go('/library/collections'); }
		paintLib();
		try { update(); } catch (e) { /* crumb follows with the next update */ }
	};
	const menu = () => qs('.gr-lib-menu', lib);
	const closeMenu = () => { const m = menu(); if (m) m.hidden = true; };
	lib.addEventListener('click', e => {
		const t = e.target.closest('[data-act]');
		if (!t || !lib.contains(t)) { if (!e.target.closest('.gr-lib-sortwrap')) closeMenu(); return; }
		const id = Number(t.dataset.id);
		const act = t.dataset.act;
		if (act !== 'sortmenu' && act !== 'sort') closeMenu();
		if (act === 'select') { libSel = id; paintLib(); }
		else if (act === 'app') go('/library/app/' + id);
		else if (act === 'play') playApp(id);
		else if (act === 'store') openWeb('https://store.steampowered.com/app/' + id + '/');
		else if (act === 'chat') { if (dockMode === 'mini') setDock('open'); openChat(id); }
		else if (act === 'filter') setFilter(t.dataset.f);
		else if (act === 'sortmenu') {
			const m = menu();
			m.innerHTML = SORTS.map(([k, label]) => `<button type="button" role="menuitemradio" aria-checked="${k === libState.sort}" class="${k === libState.sort ? 'gr-on' : ''}" data-act="sort" data-s="${k}">${esc(label)}</button>`).join('');
			m.hidden = !m.hidden;
		} else if (act === 'sort') { libState.sort = t.dataset.s; saveLib(); closeMenu(); paintLib(); }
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
	// Split: arrow keys move through the list, Enter opens the game, Escape clears the search
	const onLibKey = e => {
		if (lib.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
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
		const m = r.match(/^\/library\/collection\/([^/]+)/);
		libRouteFilter = m ? 'c:' + decodeURIComponent(m[1]) : null;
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
