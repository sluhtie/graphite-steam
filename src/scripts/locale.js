	// Keep existing language detection and original strings as the fallback.
	// Entries that are functions (counts like LS.games) stay as they are: a
	// catalog translates those through its own section (libraryFormats).
	const translate = (original, strings) => {
		if (strings == null || typeof original === 'function') return original;
		if (typeof original !== 'object' || original === null || typeof strings !== 'object') return strings;
		const result = Array.isArray(original) ? original.slice() : { ...original };
		for (const [key, value] of Object.entries(strings)) {
			if (value != null) result[key] = translate(original[key], value);
		}
		return result;
	};
