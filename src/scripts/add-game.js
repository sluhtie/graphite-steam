	/* --- Add a game ------------------------------------------------------------------------
	 * Steam keeps this behind "Add a Game" in its bottom bar, which the clean
	 * navigation and Graphite 2.0 move out of sight. A "+" of ours opens the two
	 * entries: add a non-Steam game, activate a product. Below them, what plugins put into
	 * Steam's menus "Games" and "Library", which are out of sight as well (plugin-menus.js).
	 * (Included into shell.js and nav.js: uses W, T, steamUrl and pluginEntries from there.)
	 */
	// One of Steam's own menus (Millennium hands out its parts) with entries of ours: groups
	// of { label, run }, a line between them. As a window of its own (bForcePopup) it also
	// shows over store and community pages, which Steam draws on top of this window.
	const steamMenu = (at, title, groups, options, byKey) => {
		const A = W.MILLENNIUM_API;
		if (!A.Menu || !A.MenuItem || !A.showContextMenu) throw new Error('no menus');
		const make = W.SP_REACT.createElement;
		// Steam's menus only know Escape: here the arrow keys move, Enter and Space pick
		const onKeyDown = e => {
			const row = e.currentTarget;
			const all = [...row.parentElement.children].filter(x => x.tabIndex === 0);
			const step = { ArrowDown: 1, ArrowUp: all.length - 1 }[e.key];
			if (step) all[(all.indexOf(row) + step) % all.length].focus();
			else if (e.key === 'Enter' || e.key === ' ') row.click();
			else return;
			e.preventDefault();
		};
		const rows = [];
		for (const group of groups.filter(list => list.length)) {
			if (rows.length && !A.MenuSeparator) break;
			if (rows.length) rows.push(make(A.MenuSeparator, { key: rows.length }));
			for (const { label, run } of group) rows.push(make(A.MenuItem, {
				key: rows.length, tabIndex: 0, onKeyDown, onSelected: run,
				className: byKey && !rows.length ? 'ContextMenuAutoFocus' : undefined, // where Steam puts the focus
			}, label));
		}
		return A.showContextMenu(make(A.Menu, { label: title }, ...rows), at, options);
	};
	const addGameMenu = (btn, popup, byKey) => {
		const menu = steamMenu(btn, T.addGame, [
			[{ label: T.addNonSteam, run: () => steamUrl('steam://open/addnonsteamgame') }, { label: T.activate, run: () => steamUrl('steam://open/activateproduct') }],
			[...pluginEntries('Games Root Menu'), ...pluginEntries('Library Supernav')],
		], { bForcePopup: !!popup, bOverlapHorizontal: true, bPreferPopLeft: true }, byKey);
		btn.setAttribute('aria-expanded', 'true');
		menu.SetOnHideCallback(() => {
			btn.setAttribute('aria-expanded', 'false');
			if (byKey) btn.focus();
		});
	};
	const bindAddGame = (btn, popup) => {
		btn.title = T.addGame;
		btn.setAttribute('aria-label', T.addGame);
		btn.setAttribute('aria-haspopup', 'menu');
		btn.setAttribute('aria-expanded', 'false');
		btn.addEventListener('click', e => {
			try { addGameMenu(btn, popup, !e.detail); return; } catch (err) { /* an older Millennium */ }
			// then Steam's own button does it: its menu opens where the click was
			const own = document.querySelector('.$(AddGameButton)');
			const r = btn.getBoundingClientRect();
			if (own) own.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom }));
		});
		// in Steam's game list the keys belong to the list, which keeps Space from pressing a button
		for (const type of ['keydown', 'keyup']) btn.addEventListener(type, e => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); });
	};
