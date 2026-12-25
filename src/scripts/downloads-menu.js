	/* --- Right-click on the downloads button ------------------------------------------------
	 * Steam's own download display is in its bottom bar, which the clean navigation and
	 * Graphite 2.0 move out of sight. Steam has no menu there, but plugins add one (Steam
	 * Librarian: pause all downloads, shut down when they are done). So a right-click on
	 * our button goes on to Steam's display. For the moment that moves to where our button
	 * is, because the menu opens at its corner; you don't see it, the bar stays invisible.
	 * (Included into shell.js and nav.js.)
	 */
	const bindDownloadsMenu = btn => btn.addEventListener('contextmenu', e => {
		const bar = document.querySelector('.$(BottomBar@BottomBarContainer)');
		const own = bar && bar.querySelector('.$(DownloadStatusContent)');
		if (!own) return;
		e.preventDefault();
		const to = btn.getBoundingClientRect(), from = own.getBoundingClientRect(), at = bar.getBoundingClientRect();
		bar.style.setProperty('left', at.left + to.right - from.right + 'px', 'important');
		bar.style.setProperty('top', at.top + to.top - from.top + 'px', 'important');
		own.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
		setTimeout(() => ['left', 'top'].forEach(side => bar.style.removeProperty(side)), 1000);
	});
