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

The standalone inventory contains 187 portable implementations and 15
host declarations for 98 operations. The disk driver stays outside the
project. The first and last calls checked 202 modules, 6,763 declarations and
3,743 entries. The middle call changed one return expression in a private
copy of [`fits`](../../src/model/range.ts). The checker rejected the
unsigned width where a boolean was required. The script verifies `BODY02`
at the modified expression, that it is the only diagnostic and that the
rejected outcome exposes no program. All three commands exit successfully
when their assertions hold.

## Replay ordinary programs

With [frontend `6d8543d72`](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52)
and [target `ef5b8df`](https://github.com/tsoniclang/tsonic-javascript/tree/ef5b8df65345deaf6440e1c672035b8addc502e4), each generation checked 235 modules,
7,290 declarations and 4,047 entries. Each produced 210 ESM modules
and 16 other files including the manifest and provider closure. All 226
files matched byte for byte. The compiler used 102 verified bindings.

| Generation | Compiler used | Wall time for check and emission | Comparison |
| --- | --- | ---: | --- |
| 1 | Seed packages | 4.54 s | Reference tree |
| 2 | Output of generation 1 | 4.87 s | Identical |
| 3 | Output of generation 2 | 4.34 s | Identical |
| 4 | Output of generation 3 | 4.39 s | Identical |

All three rebuilds used isolated Node processes with no seed packages or
TypeScript. Both the seed and generation 2 located the changed return at
`model/range.ts:4:12` with just `BODY02`. Fresh processes verified the
runtime imports and the exported platform functions.

| Linux x64, Node 26.13.1 | SHA-256 |
| --- | --- |
| Standalone source inventory | `121f8aa83e2ed63b707a1007c1d2912c0f21f0a460e7a9f976d07c56464b2dcc` |
| Runtime closure | `f58c2f6ea6fa11f3790c6d47019a9f7a626f3d9f572ff7d9ddf7d4c8480e223b` |
| Combined compiler manifest | `06dcdce72f66f0793f79121738b759bdbe43981934b7a51c131d2ee6304eaeee` |

The [replay commands](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/replay/README.md) use the same project
bytes and limits on both compilers. The 3,003 ordinary outcomes comprised
1,278 acceptances, 1,706 rejections and 19 invalid inputs. A further 18,091
budget refusals covered ten dimensions. Both compilers emitted identical
files for 98 projects and refused 31. All 125 executions matched the
recorded behavior. The [case matrix](verification.md) explains what each
comparison establishes.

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

The [frontend exporter](../../scripts/frontend-project.mjs) writes portable source, project metadata, external declarations and the provider input. The [target inventory](https://github.com/tsoniclang/tsonic-javascript/blob/ef5b8df65345deaf6440e1c672035b8addc502e4/scripts/target-sources.mjs) adds the target bodies, format declarations and compiler entry points. The runtime verifier checks the pinned implementation and loads it independently. The paired services are `checkSource` and `emitJavaScript`.

- Omit `--target` on the seed build to emit a frontend-only compiler.
- Pass `--target` to the check script without a destination to check combined source without writing another generation.
- A successful `diff -qr` prints nothing. If files differ, compare inputs, inventory, runtime, Node version and platform first. Preserve the differing artifacts for review.

## Rebuild without the seed

Follow the target's [clean directory inventory](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/README.md#clean-rebuild) to copy `input`, the first self-build as `emitted`, the portable target source, the runtime manifest and the small set of Node file and project scripts. The only required `dist` file there is the filesystem publisher. The compiler reads the `.ts` inputs as data.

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

## Performance and release scope

The median rebuild took 0.97× the single seed run. In a separate
check without emission the rebuilt compiler allocated about three times
as much as the seed, 4.10 GB against 1.36 GB. See the [full measurements](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/cost/README.md)
for the conversion workload, all fourteen loops, spread and code size.

The seed remains available for comparison and recovery. Its retirement
requires a separate decision. See the [known limits](verification.md#known-limits)
and [delivery plan](../../spec/current/PLAN.md#javascript-build-status).

[← Example catalog](examples.md) · [Verification and limits →](verification.md)
