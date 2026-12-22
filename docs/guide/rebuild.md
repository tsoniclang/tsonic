# Reproduce the JavaScript compiler

[Compiler guide](../README.md) / Build and verify

**Measured on 22 December 2026.** The emitted JavaScript compiler checked the portable frontend and the JavaScript target together, emitted its successor and reproduced every output file across two more clean generations.

## What matched

| Source revisions | Modules checked | Declarations | Executable entries | Emitted ESM modules | Files per generation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier build · `3eb015979` / `da58915` | 191 | 7,175 | 3,963 | 166 | 182 |
| After module split · [`dc10c8428`](https://github.com/tsoniclang/tsonic/commit/dc10c842834039a79bd53f4b30dcaf963fc54c8b) / [`8168f7c`](https://github.com/tsoniclang/tsonic-javascript/commit/8168f7c06ec5cd5e78a6aad2b4766135f35d5f77) | 233 | 7,217 | 4,001 | 208 | 224 |

The code revisions in each row identify the frontend and target respectively. Compare generations **within a row**. Splitting the source adds 42 modules to both the checked inventory and the emitted compiler. The remaining 16 output files cover the manifest and provider closure.

| Generation | Compiler doing the work | Comparison after the split |
| --- | --- | --- |
| Seed output | Strict builds from freshly packed and installed sibling packages | Reference set of 224 files |
| First self-build | Emitted seed output | 224 identical files |
| Clean rebuild | First self-build in a directory without installed packages | 224 identical files |
| Repeated rebuild | Clean rebuild | 224 identical files |

Node v26.13.1 on Linux x64 loaded the pinned runtime in a fresh process. All 102 provider functions matched their expected names and physical argument counts. The emitted compiler needed 101. The manifest includes platform evidence. Its SHA-256 on this setup was `c40e29e652597d657bf10d94638355ef43f898303fa63d4c69f9dc3d819f82f3`.

## Build from sibling checkouts

The following is the local development route. Start in the frontend repository with the target in `../tsonic-javascript`. Use fresh destinations each time. The verification above additionally packed and installed the two built packages into a fresh consumer and compared the installed build files with their sources.

```sh
npm ci --ignore-scripts
npm run build
cd ../tsonic-javascript
npm ci --ignore-scripts
npm run build

mkdir -p .temp
node ../tsonic/scripts/frontend-project.mjs .temp/input
node scripts/verify-platform.mjs .temp/input .temp/runtime
node scripts/build-frontend.mjs .temp/input .temp/runtime .temp/seed --target
node scripts/check-frontend.mjs .temp/input .temp/seed --target .temp/first
diff -qr .temp/seed .temp/first
```

The [frontend exporter](../../scripts/frontend-project.mjs) writes portable source, project metadata, external declarations and the provider input. The [target inventory](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/scripts/target-sources.mjs) adds the target bodies, format declarations and compiler entry points. The runtime verifier checks the pinned implementation and loads it independently. The paired services are `checkSource` and `emitJavaScript`.

- Omit `--target` on the seed build to emit a frontend-only compiler.
- Pass `--target` to the check script without a destination to check combined source without writing another generation.
- A successful `diff -qr` prints nothing. If files differ, compare inputs, inventory, runtime, Node version and platform first. Preserve the differing artifacts for review.

## Rebuild without the seed

Follow the target's [clean directory inventory](https://github.com/tsoniclang/tsonic-javascript/blob/26a67fee0a5214f8301a53a1660e70b194325fdc/README.md#clean-rebuild) to copy `input`, the first self-build as `emitted`, the portable target source, the runtime manifest and the small set of Node file and project scripts. The only required `dist` file there is the filesystem publisher. The compiler reads the `.ts` inputs as data.

In that directory, use the same Node version and platform. The following Linux commands remove the command search path and disable global module lookup and TypeScript stripping for each compiler process.

```sh
runner=$(command -v node)
env -i PATH=/nonexistent "$runner" --no-global-search-paths --no-experimental-strip-types \
  scripts/check-frontend.mjs input emitted --target rebuilt
diff -qr emitted rebuilt
env -i PATH=/nonexistent "$runner" --no-global-search-paths --no-experimental-strip-types \
  scripts/check-frontend.mjs input rebuilt --target repeated
diff -qr rebuilt repeated
```

## What remains open

| Area | Evidence still needed |
| --- | --- |
| Frontend acceptance | Independent clients, changed-body rejection, complete language and resource cases, refreshed architecture inventory |
| Target behavior | Execute application and library examples, exercise mutation and exceptional writes, validate provider refusals |
| Runtime and cleanup | Arithmetic edge cases, capture combinations, failed construction, suspension and worker contention |
| Reproducibility beyond these inputs | Changed-input diagnostics, accepted and rejected applications, runtime traces and cost comparisons |
| Release | Repeat the rebuild on the [verified frontend](../../spec/current/PLAN.md#frontend-verification-on-2026-12-22) and complete independent review before retiring the seed |

The current endpoint is JS emission and a reproducible compiler build. The [plan](../../spec/current/PLAN.md#javascript-build-status) tracks full G04 and G05 acceptance separately. CIL and Mojo follow later.

[← Example catalog](examples.md) · [Source organization review →](../architecture/source-review.md)
