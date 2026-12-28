	/* --- A font of your own ------------------------------------------------------------------
	 * Option "Font: Custom". The font's name is typed on the Graphite page and kept next to the
	 * options in Millennium's settings, as "Custom font" (Millennium leaves alone what isn't in
	 * skin.json). options/font-custom.css takes it from a variable, which is set here in every
	 * window of the client, and in new ones as they open. For store and community pages
	 * web-recolor.js does the same.
	 * (Included into shell.js and theme-page.js: uses W and cleanup from there.)
	 */
	(() => {
		let name = '';
		const paint = win => {
			try {
				const { style } = win.document.documentElement;
				if (name) style.setProperty('--gr-font-custom', JSON.stringify(name)); else style.removeProperty('--gr-font-custom');
			} catch (e) { /* a window that is just closing */ }
		};
		const set = v => {
			name = String(v || '');
			paint(window);
			try { for (const p of W.g_PopupManager.GetPopups()) paint(p.m_popup || p.window); } catch (e) { /* this window only */ }
		};
		try {
			const hook = W.g_PopupManager.AddPopupCreatedCallback(p => paint(p.m_popup || p.window));
			cleanup.push(() => hook.Unregister());
		} catch (e) { /* new windows keep Segoe UI */ }
		const onFont = e => { if (e.detail && e.detail.name === 'Custom font') set(e.detail.value); };
		window.addEventListener('graphite-condition', onFont);
		cleanup.push(() => window.removeEventListener('graphite-condition', onFont));
		(async () => {
			try {
				const r = await W.Millennium.callServerMethod('core', 'Core_GetBackendConfig', []);
				const { themes } = typeof r === 'string' ? JSON.parse(r) : r;
				set(themes.conditions[themes.activeTheme]['Custom font']);
			} catch (e) { /* Segoe UI */ }
		})();
	})();
