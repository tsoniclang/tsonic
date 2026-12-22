# Reproduce the JavaScript compiler

[Compiler guide](../README.md) / Build and verify

The production builder is an emitted Tsonic compiler. The frontend builds
on its own. The JavaScript package adds the target's sources at build time
and publishes one compiler with one set of program handles.

## Starting compiler

Use Linux x64 and Node 26.13.1. With `TSONIC_BOOTSTRAP` unset, the build
fetches the [starting compiler](https://github.com/tsoniclang/tsonic-javascript/releases/download/bootstrap-js-1/bootstrap-js-1.json.gz) from the
[bootstrap-js-1 prerelease](https://github.com/tsoniclang/tsonic-javascript/releases/tag/bootstrap-js-1).
The [lock](../../bootstrap/lock.json) records the URL, exact size and
digest, source revisions and host. From the frontend checkout, run
`node scripts/build.mjs`. It works without an npm install.

For an offline build, download that file once, keep it outside the
output directory and use an absolute path.

```sh
export TSONIC_BOOTSTRAP=/absolute/path/bootstrap-js-1.json.gz
node scripts/build.mjs
```

To verify the starting compiler and runtime independently, run
`node scripts/bootstrap.mjs`. Each invocation with the variable unset
downloads a fresh copy. A failed download, an invalid local path or a
digest mismatch stops the build. A supplied path always selects the
local file. The builder stages new output only after verification.

Both commands verify the archive before importing any compiler code.
The archive SHA-256 is
`ba96237abfe7fb048567e10c7e2e931439a250bd04e47c6390f42e44230370e5`.
Inside are 226 files totaling 2,622,677 bytes. The uncompressed file
index uses UTF-8 paths in bytewise order. Each line contains the SHA-256
of one file, two spaces, its path and a newline. The index digest is
`dd1f2cb1a6f870d39d11cb9bbdb296c7a8b1122d6aedc4ceb649af88e07c48e8`.

The builder checks sources from the [ordered inventory](../../bootstrap/sources.mjs)
and [host contracts](../../bootstrap/declarations.mjs). It verifies the
Node operations, including the current [provider entry](../../bootstrap/node.mjs),
before emitting the package. After a successful build `dist/index.js`
exports the public calls and `dist/compiler/` contains the emitted files,
their manifest and the Node providers. The build stages fresh files under
`.temp/` and preserves any previous `dist` there. The installed compiler
runs without the archive, TypeScript or a source checkout.

### Recover the archive

In fresh sibling directories named `tsonic` and `tsonic-javascript`, check
out [the historical frontend](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52)
and [the historical target](https://github.com/tsoniclang/tsonic-javascript/tree/ef5b8df65345deaf6440e1c672035b8addc502e4).
Set `current` to the absolute path of the current frontend checkout.
Start in the historical frontend directory. This is the only route that
builds a compiler with TypeScript. It uses the historical package locks.

```sh
npm ci --ignore-scripts
npm run build
cd ../tsonic-javascript
npm ci --ignore-scripts
npm run build
mkdir -p .temp
node ../tsonic/scripts/frontend-project.mjs .temp/input
node scripts/verify-platform.mjs .temp/input .temp/runtime
node scripts/build-frontend.mjs .temp/input .temp/runtime .temp/one --target
node scripts/check-frontend.mjs .temp/input .temp/one --target .temp/two
diff -qr .temp/one .temp/two
node "$current/scripts/pack-bootstrap.mjs" .temp/two .temp/bootstrap-js-1.json.gz
export TSONIC_BOOTSTRAP="$PWD/.temp/bootstrap-js-1.json.gz"
cd "$current"
node scripts/bootstrap.mjs
```

The recovery run used both source revisions above with their original
package locks and no starting archive. It reproduced the published
421,446-byte file exactly. Fresh checkouts of the current pair then
downloaded that file and produced the same compiler files as offline builds.

The packer requires the locked manifest, provider identity and entire
uncompressed index. Keep the pinned archive and original checkouts separate
from the current build. A missing, corrupt or mismatched file stops the build.
Changing the pin needs its own reviewed recovery and rebuild evidence.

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
project. The first and last calls checked 202 modules, 6,837 declarations and
3,749 entries. The middle call changed one return expression in a private
copy of [`fits`](../../src/model/range.ts). The checker rejected the
unsigned width where a boolean was required. The script verifies `BODY02`
at the modified expression, that it is the only diagnostic and that the
rejected outcome exposes no program. All three commands exit successfully
when their assertions hold.

## Build and verify the linked compiler

Use a matched pair of sibling checkouts. Start in `tsonic`. To build
offline, keep the verified `TSONIC_BOOTSTRAP` path exported in both
checkouts. The linked build takes its
frontend sources and build functions from the local package.

```sh
node scripts/build.mjs
cd ../tsonic-javascript
npm ci --ignore-scripts
node scripts/build.mjs
work=$(mktemp -d "$PWD/.temp/rebuild.XXXXXXXX")
node ../tsonic/scripts/frontend-project.mjs "$work/input"
node scripts/verify-platform.mjs "$work/input" "$work/runtime"
node scripts/build-frontend.mjs "$work/input" "$work/runtime" "$work/one" --target
node scripts/check-frontend.mjs "$work/input" "$work/one" --target "$work/two"
diff -qr "$work/one" "$work/two"
```

The pinned compiler emits `dist/compiler` from the current sources.
That compiler knows the new [constant sharing rule](compiler-source.md#when-a-constant-can-be-shared).
When it recompiles the same sources into `one`, private literals replace
some inline records. Compare `one` to `two` and subsequent generations.
A successful `diff` prints nothing.

For the full suites, run `npm ci --ignore-scripts` and `npm test` in a
clean frontend checkout, then in its sibling target checkout. TypeScript
checks client types and reads test declarations. The frontend and target
bodies are built with the pinned compiler. Use the [pixel reader](../examples/inspect.mjs)
to inspect one project directly.

## Current compiler

| Stage | Checked modules | Declarations | Entries | Emitted ESM modules |
| --- | ---: | ---: | ---: | ---: |
| Standalone source check | 202 | 6,837 | 3,749 | — |
| Frontend with its public bridge | 204 | 6,888 | 3,810 | 183 |
| Frontend and JS target | 236 | 7,377 | 4,065 | 211 |

The linked compiler selects 102 provider bindings. Its 211 modules,
manifest and 15 provider files make 227 files. In the first regeneration,
2,127 private records replace 3,420 inline arguments across 122 modules.
Expanding the records reproduces every original byte. After that step
all four successive outputs agree byte for byte. The manifest SHA-256 is
`12f3e26d0c82025f9ce25893beaa6224c9a1d2dc3245baba5eb2968042622b83`.
The [case matrix](verification.md) separates the current source and
target checks from the original baseline.

## Cutover checks

On the first self-hosted package pair, the frontend passed 910 checks.
A clean consumer installed the frontend and repeated 751 of them.
The linked target passed 115 checks. The compiler accepted 235 modules,
7,299 declarations and 4,056 entries. It emitted 210 ESM modules with
102 bindings. The installed compiler and three fresh successors agreed
on all 226 files. The final successor ran the combined source check.
The manifest SHA-256 for this checkpoint was
`318c91cfcf73b4b712a33bd53593c36ad685424b3bd1a582d86c0821bb6aa002`.

The two additional frontend checks cover malformed and foreign handles
and private dependency paths. The standalone and linked test readers
matched the frozen ordered graph in both traversal orders. All 21,094
recorded source outcomes agreed, including 18,091 budget refusals. The
target repeated the 98 emitted cases, 31 refusals and 125 runs. The
Node decoder now enforces the unsigned byte limit before decoding. This
changes the provider digest and the compiler manifest relative to the
starting compiler. The archived compiler itself stays unchanged.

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

Keep the archive variable set. Run the following in a new frontend tree.
The sibling package needs the matching frontend source and build tools
only during its build. The TypeScript tool in the frontend's development
dependencies checks Node test clients.

```sh
node scripts/build.mjs
cd ../tsonic-javascript
npm ci --ignore-scripts
npm run build
mkdir -p .temp
node ../tsonic/scripts/frontend-project.mjs .temp/input
node scripts/check-frontend.mjs .temp/input dist/compiler --target .temp/first
node scripts/check-frontend.mjs .temp/input .temp/first --target .temp/second
diff -qr .temp/first .temp/second
```

The [frontend exporter](../../scripts/frontend-project.mjs) writes
`project.json`, `input.ts` and `src/`. The target adds its portable source,
format declaration and platform bindings. Run with `--target` and no output
directory for a combined source check. Use fresh destinations for every
generation. Keep any differing artifacts when investigating a mismatch.

## Rebuild without the seed

Follow the target's [clean directory inventory](https://github.com/tsoniclang/tsonic-javascript/blob/main/README.md#clean-rebuild) to copy `input`, the first self-build as `emitted`, the portable target source, the runtime manifest and the small set of Node file and project scripts. The only required `dist` file there is the filesystem publisher. The compiler reads the `.ts` inputs as data.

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

The historical pair remains available for recovery and independent comparison. See the [known limits](verification.md#known-limits)
and [delivery plan](../../spec/current/PLAN.md#javascript-build-status).

[← Example catalog](examples.md) · [Verification and limits →](verification.md)
