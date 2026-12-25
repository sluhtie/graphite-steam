	/* --- What plugins add to Steam's menus -------------------------------------------------
	 * Plugins (Steam Nativefier, Custom Buttons) put entries into the menus under Steam's
	 * tabs and into "Games". Graphite 2.0 has no such tabs, and the clean navigation keeps
	 * those menus shut. Each menu is a window of its own that is always there, shown or not,
	 * so its entries can be read and clicked. Steam's own are all among its texts, as
	 * "Menu_...", in every language; what isn't comes from a plugin.
	 * (Included into shell.js and nav.js: uses W from there.)
	 */
	let menuTexts = null;
	const pluginEntries = title => {
		const found = [];
		try {
			menuTexts = menuTexts || new Set([...W.LocalizationManager.m_mapTokens].filter(([key]) => key.startsWith('Menu_')).map(([, text]) => String(text).trim()));
			W.g_PopupManager.m_mapPopups.forEach(popup => {
				if (popup.m_strTitle !== title || !popup.m_popup) return;
				const items = [...popup.m_popup.document.querySelectorAll('.contextMenuItem')].map(item => ({ label: item.textContent.trim(), run: () => item.click() }));
				// (a client whose texts have other names: then nothing is told apart)
				if (items.some(item => menuTexts.has(item.label))) found.push(...items.filter(item => item.label && !menuTexts.has(item.label)));
			});
		} catch (e) { /* another client */ }
		return found;
	};
