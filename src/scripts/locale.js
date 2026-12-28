	// Graphite's texts: src/locales/<language>.json, the same keys in every
	// file; the build embeds the sections a script asks for. Whatever a
	// language lacks, and every language without a file, is English.
	const translate = (original, strings) => {
		if (strings == null) return original;
		if (typeof original !== 'object' || original === null || typeof strings !== 'object') return strings;
		const result = Array.isArray(original) ? original.slice() : { ...original };
		for (const [key, value] of Object.entries(strings)) {
			if (value != null) result[key] = translate(original[key], value);
		}
		return result;
	};
	const texts = (catalogs, language, section) => translate(catalogs.english[section], catalogs[language] && catalogs[language][section]);
	// The address Steam's UI was loaded with, which says the language and the country. (Not
	// w.location: Big Picture puts its own routes there, and they stay when it is closed.)
	const clientUrl = w => {
		const [loaded] = w.performance.getEntriesByType('navigation');
		return new URL(loaded ? loaded.name : w.location.href);
	};
	// file for the client's language, and for a store / community page's
	const clientLanguage = steamLang => (steamLang === 'latam' ? 'spanish' : steamLang);
	const pageLanguage = () => ({ de: 'german', es: 'spanish', fr: 'french', ru: 'russian' }[(document.documentElement.lang || '').slice(0, 2).toLowerCase()] || 'english');
	// "{count} games": one text for every number, or one per plural form of
	// Intl.PluralRules (Russian needs four)
	const countText = (forms, n, locale) => {
		const text = typeof forms === 'string' ? forms : forms[new Intl.PluralRules(locale).select(n)] || forms.other;
		return text.replace('{count}', n.toLocaleString(locale));
	};
