# npm package status & release guide

**Package name:** `8bit-sfx` · **This version:** 1.2.0 · **On npm:** `1.0.0` is `latest`
(published 2026-08-02). 1.2.0 is prepared here and waits for a release; it includes everything in
1.1.0, which was never published on its own.

<https://www.npmjs.com/package/8bit-sfx>

## Publishing

`main` is not what people install. `npm install 8bit-sfx` gives them the last version you
published, so a merge changes nothing for them until you do one of these.

### From GitHub (works from a phone, no codes to type)

**Once, ever.** Tell npm to trust this repository. Sign in at npmjs.com, then **Packages →
8bit-sfx → Settings → Trusted publishing**. Choose **GitHub Actions** and fill in, exactly (it is
case-sensitive, and npm only notices a typo when you publish):

| Field | Value |
|---|---|
| Organization or user | `cportka` |
| Repository | `8bit-sfx` |
| Workflow filename | `publish.yml` |
| Environment name | *(leave empty)* |
| Allowed actions | allow publishing directly with **`npm publish`** |

Do this just before a release: npm drops a trusted publisher that hasn't published anything
within two days of being added, and you would have to add it again.

**Each release.**

1. Merge the PR that bumps the version (`package.json`, `CHANGELOG.md` and the README's
   `**Version:**` line; the tests insist they agree).
2. On GitHub: **Releases → Draft a new release → Choose a tag**, type `vX.Y.Z` to match
   `package.json`, **Create new tag**, then **Publish release**.
3. The `publish` workflow checks that the tag matches, runs the tests and publishes. Watch it
   under **Actions**; it takes a few minutes.

**To rehearse** without publishing: **Actions → publish → Run workflow**. It does everything
except the upload. (Releases marked *pre-release* are treated as rehearsals too. A rehearsal of a
version that is already on npm stops with "cannot publish over": that's npm's own check.)

Once this has worked, you can close the older door: package **Settings → Publishing access →
Require two-factor authentication and disallow tokens**. Trusted publishing is unaffected.

### From a laptop

```sh
git checkout main && git pull            # publish exactly what was merged
npm test
npm login                                # first time on this machine
npm publish                              # npm asks for your 2FA code, or opens the browser for it
```

Then tag it: `git tag v1.2.0 && git push origin v1.2.0`. If the GitHub route above is set up,
don't also publish a *GitHub Release* for a version you published this way: its workflow would
fail trying to publish the same version twice. Harmless, but red.

### When it goes wrong

| You see | It means |
|---|---|
| `ENEEDAUTH` in the workflow | npm doesn't recognise the workflow. A field above has a typo or different capitals, or the trusted publisher expired. Delete it and add it again. |
| `This release is tagged … but package.json says …` | The tag doesn't match. Delete the release *and its tag*, then make it again with the right one. |
| `E403 … cannot publish over the previously published versions` | That version is already on npm. Versions can't be reused; bump it. |
| `E403 … Two-factor authentication or granular access token … is required` | From a laptop only: turn on 2FA at npmjs.com → Account → Two-Factor Authentication, then `npm login` again. The version number was not used up. |

## After publishing

Check it landed: `npm view 8bit-sfx version`, or look for the green tick on the package page.

Projects that use it:

- **Forward Ho!** depends on `^1.0.0`, so any 1.x fits: `npm update 8bit-sfx`, commit the
  lockfile. The package now has its own types, so `src/types/8bit-sfx.d.ts` can go.
- **pixel-rpg** carries a copy of three files in `vendor/8bit-sfx/` and tests that they match the
  package byte for byte. Nothing since 1.0.0 has touched those files, so there is nothing to do.
- Anyone still on `^0.4.1` has to move to `^1.0.0` by hand; a caret never crosses from 0.x to 1.x.

## What the version number promises

Since 1.0.0 the exported functions, the shape of a catalog entry and the effect names are covered
by SemVer. New categories, new fields and new options are **minor**; renaming or removing
anything is **major**. Existing **names keep their audio**: `tests/golden.json` holds a digest
of every category, and there is no option to overwrite one.

**Songs are the exception, for now.** `tests/golden-songs.json` catches an *accidental* change to
what a name composes, but the README says how songs sound may still improve in a minor release. If
you change them on purpose, delete that file and record it again:
`RECORD_SONGS=1 FULL=1 node --test tests/music.test.mjs`. When they're settled, say so in the
README and stop doing that.

Every category holds the same number of effects (202), and the tests check it.

## What the package contains

`src/` (the engine, the songs in `src/music/`, and their types), `sfx/manifest.json` (the catalog),
`scripts/generate.mjs` and `CHANGELOG.md`: about **500 kB** to download, 3.8 MB unpacked, most of it
the catalog. No audio files:
people who want WAVs run `npm run generate`, or use the ⬇ button on the testing page. To see
exactly what would ship: `npm pack --dry-run`.
