# Releasing CSpell LSP

Dependabot proposes updates for npm dependencies and GitHub Actions every Monday.
Review changes to CSpell's Node.js requirements before merging. Keep `cspell-lib`
pinned to the exact version tested. Merge related changes before choosing a new
server version. Development-only updates can wait until the next release.

## Release from main

Start from a clean, up-to-date `main` after CI passes. Use `minor` or `major`
in place of `patch` for new features or breaking changes.

```sh
npm version patch
git push origin main
# Wait for CI to pass on the version commit.
git push origin "v$(node -p 'require("./package.json").version')"
```

The Publish workflow checks that the tag matches the package version and its
commit is on `main`. It runs CI and publishes the tested Node.js 24 tarball.
Stable versions use `latest` and prereleases use `next`. A GitHub release
is created only after npm reports the same SHA-512 integrity for that version.

## First version only

The repository starts at 2.0.0. Skip `npm version` for this release.

1. Restrict the GitHub `npm` environment to tags matching `v*`. Add a short-lived
   npm stage-only token scoped to `@moonfruit` as its `NPM_STAGE_TOKEN` secret.
2. Push `v2.0.0`. This stages the tested package and creates a public
   `0.0.0-stage` placeholder. Remove the secret after staging and revoke the
   token on npm.
3. Check the version and digest in npm's Staged Packages page. Approve with 2FA.
4. Once the version is public, run `gh workflow run publish.yml --ref v2.0.0`.
   A manual run verifies the public package and finishes the GitHub release
   without submitting the package again.

## Later versions

Before the next release, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
for GitHub owner `moonfruit`, repository `cspell-lsp`, workflow `publish.yml`
and environment `npm`. Allow direct publishing. Complete the first OIDC
publish within two days of creating the trust configuration.

If npm has already accepted a version, dispatch Publish on the existing tag
to finish a missing GitHub release. If publishing failed before npm received
the package, rerun the failed tag workflow after fixing the cause.
