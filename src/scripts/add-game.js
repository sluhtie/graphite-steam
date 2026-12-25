	/* --- Add a game ------------------------------------------------------------------------
	 * Steam keeps this behind "Add a Game" in its bottom bar, which the clean
	 * navigation and Graphite 2.0 move out of sight. A "+" of ours opens the two
	 * entries: add a non-Steam game, activate a product. Below them, what plugins put into
	 * Steam's menus "Games" and "Library", which are out of sight as well (plugin-menus.js).
	 * The menu is one of Steam's own (Millennium hands out its parts), like the game
	 * menu on a right-click. As a window of its own (popup) it also shows over store
	 * and community pages, which Steam draws on top of this window.
	 * (Included into shell.js and nav.js: uses W, T, steamUrl and pluginEntries from there.)
	 */
	const addGameMenu = (btn, popup, byKey) => {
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
		const row = (label, run, first) => make(A.MenuItem, {
			key: label, tabIndex: 0, onKeyDown, onSelected: run,
			className: first && byKey ? 'ContextMenuAutoFocus' : undefined, // where Steam puts the focus
		}, label);
		const extra = A.MenuSeparator ? [...pluginEntries('Games Root Menu'), ...pluginEntries('Library Supernav')] : [];
		const menu = A.showContextMenu(make(A.Menu, { label: T.addGame },
			row(T.addNonSteam, () => steamUrl('steam://open/addnonsteamgame'), true),
			row(T.activate, () => steamUrl('steam://open/activateproduct')),
			extra.length ? make(A.MenuSeparator, { key: '-' }) : null,
			...extra.map(entry => row(entry.label, entry.run))), btn, { bForcePopup: !!popup, bOverlapHorizontal: true, bPreferPopLeft: true });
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
