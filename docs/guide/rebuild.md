# Reproduce the JavaScript compiler

[Compiler guide](../README.md) / Build and verify

**Measured on 22 December 2026.** The emitted JavaScript compiler checked the portable frontend and the JavaScript target together, emitted its successor and reproduced every output file across two more clean generations.

## Check the frontend on its own

After building the frontend, run these commands from that checkout.
No JavaScript target package is needed.

```sh
node scripts/check-portable.mjs
node scripts/check-portable.mjs --changed
node scripts/check-portable.mjs
```

The first and last calls checked 202 modules, 6,763 declarations and
3,750 entries. The middle call changed one return expression in a private
copy of [`fits`](../../src/model/range.ts). The checker rejected the
unsigned width where a boolean was required. The script verifies `BODY02`
at the modified expression, that it is the only diagnostic and that the
rejected outcome exposes no program. All three commands exit successfully
when their assertions hold.

## Replay ordinary programs

With [frontend `266da0629`](https://github.com/tsoniclang/tsonic/tree/266da06298dad0796b16c1093ea60231b6f2f5f3)
and [target `201e4b6`](https://github.com/tsoniclang/tsonic-javascript/tree/201e4b6e1ce1a11139da94117f22e54c4918f90d), each generation
checked 235 modules and emitted 210 ESM modules. All 226 files matched
byte for byte. The compiler used 102 reviewed provider bindings.
The Linux x64 Node 26.13.1 manifest digest was
`195712c5643b67037368cb07248de2bc44be1a3e963c11285da08ff276ab8df0`.

The [replay commands](https://github.com/tsoniclang/tsonic-javascript/tree/201e4b6e1ce1a11139da94117f22e54c4918f90d/test/replay)
use the same projects and limits with the seed and rebuilt compiler.
They compare 1,240 acceptances, 1,706 rejections, 18,091 budget stops
and 19 invalid inputs. For the JS cases, 78 projects produced identical
files, 28 were refused, and 105 executions matched the original traces
and exit statuses. Each generation reported `model/range.ts 4 12 BODY02`
when given the changed compiler input.

## Earlier rebuilds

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

The [frontend exporter](../../scripts/frontend-project.mjs) writes portable source, project metadata, external declarations and the provider input. The [target inventory](https://github.com/tsoniclang/tsonic-javascript/blob/201e4b6e1ce1a11139da94117f22e54c4918f90d/scripts/target-sources.mjs) adds the target bodies, format declarations and compiler entry points. The runtime verifier checks the pinned implementation and loads it independently. The paired services are `checkSource` and `emitJavaScript`.

- Omit `--target` on the seed build to emit a frontend-only compiler.
- Pass `--target` to the check script without a destination to check combined source without writing another generation.
- A successful `diff -qr` prints nothing. If files differ, compare inputs, inventory, runtime, Node version and platform first. Preserve the differing artifacts for review.

## Rebuild without the seed

Follow the target's [clean directory inventory](https://github.com/tsoniclang/tsonic-javascript/blob/201e4b6e1ce1a11139da94117f22e54c4918f90d/README.md#clean-rebuild) to copy `input`, the first self-build as `emitted`, the portable target source, the runtime manifest and the small set of Node file and project scripts. The only required `dist` file there is the filesystem publisher. The compiler reads the `.ts` inputs as data.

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

Operation costs, final release checks and independent review are tracked
in the [plan](../../spec/current/PLAN.md#javascript-build-status).
Seed retirement needs a separate decision. CIL and Mojo follow later.

[← Example catalog](examples.md) · [Source organization review →](../architecture/source-review.md)
