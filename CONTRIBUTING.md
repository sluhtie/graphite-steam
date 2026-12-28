# Contributing to Graphite

Bug reports, ideas, translations and code are all welcome. You don't need to know CSS to help.

## Reporting a bug

Use the [bug form](https://github.com/sluhtie/graphite-steam/issues/new?template=1-bug.yml). What helps most:

- a screenshot of the whole Steam window,
- the versions of Graphite and Millennium, and which plugins are switched on,
- your display scaling. At 150 % a Full HD window is only 1280 pixels wide, and some bugs only show there.

A plugin that looks off has [its own form](https://github.com/sluhtie/graphite-steam/issues/new?template=2-plugin.yml). Errors that come from Millennium belong to [Millennium](https://github.com/SteamClientHomebrew/Millennium/issues).

## Ideas

[One issue per idea](https://github.com/sluhtie/graphite-steam/issues/new?template=3-idea.yml), please. For something bigger, open the issue before you write code: it saves you work if it's already planned or wouldn't fit.

## Translations

Every language is one file in [`src/locales/`](src/locales), with the same keys as `english.json`. To correct a text, change it there; you can do that right on GitHub. For a new language, open an issue first: the language also has to be mapped to Steam's name for it in `src/scripts/locale.js`.

## Code

You need [Node.js](https://nodejs.org) 18 or newer, there is nothing to install besides that. Steam and Millennium are only needed to look at the result.

1. Fork the repository and clone your fork into Steam's theme folder:

   ```powershell
   cd "C:\Program Files (x86)\Steam\millennium\themes"
   git clone https://github.com/<you>/graphite-steam
   ```

2. Change the files in `src/`. `build/` is generated, never edit it by hand.
3. Run `npm run build` and restart Steam. Store and community pages take the new build with the next page already.
4. Run `npm test`. GitHub runs the same tests on your pull request.
5. Commit your change together with `build/` and open the pull request.

Where things are, and how the build works, is in the README under [How it works](README.md#how-it-works) and [Development](README.md#development).

### Good to know

- **Colors and corners** come from variables (`--gr-surface`, `--gr-text-2`, `--gr-radius` ...), so they follow everyone's settings. No fixed colors for surfaces and texts.
- **Steam's classes** are written as `$(Key)` or `$(Key@Anchor)`. The build takes them from `tools/classmap-snapshot.json`; one that isn't in there has to be added.
- **`:has()` is expensive** in Steam's browser. Use it in the last part of a selector, behind a class or id. `npm test` tells you when a selector would slow down a page.
- **Nothing leaves the computer.** No requests to other servers, no tracking.
- **An option** needs an entry in `skin.json`, texts in `src/locales/` and a line in the README's table.
- Test with **Corners: Sharp** and in a narrow window too, both are easy to miss.

### Pull requests

Keep it to one topic. A sentence on the why and two screenshots make the review quick. If something small is missing, I may add it on your branch instead of sending you back and forth, and you're credited in the release notes.

The version number and the news in the README are done with the release, leave them as they are.

By contributing you agree that your work is under the [MIT license](LICENSE), like the rest of Graphite. The [code of conduct](CODE_OF_CONDUCT.md) applies everywhere here.
