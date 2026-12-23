# Releasing CSpell LSP

Dependabot proposes updates for npm dependencies and GitHub Actions every Monday.
Review changes to CSpell's Node.js requirements before merging. Keep `cspell-lib`
pinned to the exact stable version tested. Development-only updates can wait
until the next release.

## Versioning

Starting with 10.7.0, the server follows the major and minor versions of
`cspell-lib`. Run `npm run --silent version:next` to calculate the next stable
server version from npm's `latest` and the pin in `package.json`.

- On a new CSpell major or minor, start at patch zero. Moving from server
  10.7.3 to CSpell 10.8.2 produces server 10.8.0.
- On the same major and minor, increment the server patch once per release.
  This covers server changes and CSpell patch updates, even when combined.
- The calculator rejects a move to an older major or minor. Review breaking
  changes separately before releasing under this policy.

## Release from main

Start from a clean, up-to-date `main` after CI passes. Review the calculated
version before creating the version commit and local tag.

```sh
version="$(npm run --silent version:next)" && echo "$version"
npm version "$version"
git push origin main
# Wait for CI to pass on the version commit.
git push origin "v$version"
```

The Publish workflow checks the tag, the CSpell major and minor versions, and
the commit's presence on `main`. CI tests Node.js 26.0.0 and the latest 26.x,
then the workflow publishes the tarball tested on the latest 26.x.
Stable versions use `latest` and prereleases use `next`. A GitHub release
is created only after the npm SHA-512 digest and the downloaded tarball
both match the tested artifact.

## Trusted publishing and recovery

Restrict the GitHub `npm` environment to tags matching `v*`. Configure
[npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for GitHub
owner `moonfruit`, repository `cspell-lsp`, workflow `publish.yml` and environment
`npm`. Allow direct publishing.

npm may accept a package before it becomes publicly available. The workflow
allows up to ten minutes each for the version metadata and the tarball to
become available. A digest or file mismatch fails immediately.
If either request times out after npm accepted the upload, wait for the package
to become downloadable, then dispatch Publish on the existing tag to verify it
and finish the GitHub release. If the upload itself failed, rerun the failed tag
workflow after fixing the cause.
