	// Keep existing language detection and original strings as the fallback.
	const translate = (original, strings) => {
		if (strings == null) return original;
		if (typeof original !== 'object' || original === null || typeof strings !== 'object') return strings;
		const result = Array.isArray(original) ? original.slice() : { ...original };
		for (const [key, value] of Object.entries(strings)) {
			if (value != null) result[key] = translate(original[key], value);
		}
		return result;
	};
