# Checklist before a release

Go through this before tagging a new version (`vX.Y.Z`). The release itself
is described in the [README](../README.md#neue-version-veröffentlichen).

## Docs and manifests

- [ ] **Docs and manifests are updated** for everything since the last tag
      (`git log vLAST..HEAD`):
  - [ ] [CHANGELOG.md](../CHANGELOG.md): a section `## X.Y.Z (date)` with
        what changed since the last tag, as users see it, newest first.
        Changes collected under `## Unreleased` move into it.
  - [ ] [manifests/](../manifests/README.md): the manifest of every component
        that changed (behaviour, texts, open questions), the component table
        and the overview in `manifests/README.md`.
  - [ ] [manifests/tests.md](../manifests/tests.md): new or changed test files.
  - [ ] [test/fixtures/README.md](../test/fixtures/README.md): every new
        fixture has its entry; fixtures not kept are deleted.
  - [ ] [README.md](../README.md): what the D.E.P.P. does, as users see it.
  - [ ] Wiki draft [docs/wiki/D.E.P.P..wiki](wiki/D.E.P.P..wiki): user-visible
        changes. Ben updates the live wiki page himself; `manifests/README.md`
        says which version the live page matches.
  - [ ] Version numbers in examples still fit (e.g. `v<version>` in
        `manifests/bookmarklet.md`).

## Code

- [ ] `npm test` passes.
- [ ] `npm run build` is clean (and built without `DEPP_PAGES_URL`, so
      `dist/` points to GitHub Pages, not the mock).
- [ ] `git status` is clean: nothing left out, no scratch files.

## Release

- [ ] Version set in `package.json` **and** `package-lock.json`.
- [ ] Version commit and tag `vX.Y.Z` signed, both pushed.
- [ ] The release workflow passed; the GitHub release has `depp-X.Y.Z.js`.
- [ ] `https://ben-mor.github.io/depp/depp-X.Y.Z.js` answers 200, and the
      previous version still does.
