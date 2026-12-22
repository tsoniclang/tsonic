# Reproduce the JavaScript compiler

[Compiler guide](../README.md) / Build and verify

The production builder is an emitted Tsonic compiler. The frontend builds
on its own. The JavaScript package adds the target's sources at build time
and publishes one compiler with one set of program handles.

## Starting compiler

Use Linux x64 and Node 26.13.1 to rebuild the compiler. Running the
prebuilt [JavaScript package](https://www.npmjs.com/package/@tsonic/javascript/v/0.2.0)
requires no rebuild.

In the frontend checkout, run `node scripts/build.mjs`. With
`TSONIC_BOOTSTRAP` unset the builder downloads the
[0.2.0 tarball](https://registry.npmjs.org/@tsonic/javascript/-/javascript-0.2.0.tgz)
directly from npm. The frontend build needs no npm install or target
checkout. The [lock](../../bootstrap/lock.json) pins its 437,603 bytes,
SHA-512 integrity, source revisions and host. To build offline, save the
same tarball outside `dist` and select it explicitly.

```sh
export TSONIC_BOOTSTRAP=/absolute/path/tsonic-javascript-0.2.0.tgz
node scripts/build.mjs
```

Run `node scripts/bootstrap.mjs` to check the starting compiler and
platform on their own. Both commands check the compressed bytes before
expansion and validate all 238 paths in memory. Only 227 regular files
from `package/dist/compiler/` are written. The [reader](../../bootstrap/tar.mjs)
accepts the short ustar paths of this release. Missing, extra, repeated
or linked entries fail. An unavailable download or a bad local file
stops the build and leaves the previous `dist` intact. The two sources
never substitute for each other.

The builder checks sources from the [ordered inventory](../../bootstrap/sources.mjs)
and [host contracts](../../bootstrap/declarations.mjs). It verifies the
Node operations, including the current [provider entry](../../bootstrap/node.mjs),
before emitting the package. After a successful build `dist/index.js`
exports the public calls and `dist/compiler/` contains the emitted files,
their manifest and the Node providers. The build stages fresh files under
`.temp/` and preserves any previous `dist` there. The installed compiler
runs without the archive, TypeScript or a source checkout.

### Recover the archive

The recovery uses **two separate pairs** of sibling checkouts, each named
`tsonic` and `tsonic-javascript`. Use Linux x64, Node 26.13.1 and npm 11.20.0.
Set `current` to the absolute path of the current frontend checkout and `release`
to the absolute path of the second pair's frontend directory. Keep the
current JavaScript checkout next to `current`.

1. The [historical frontend](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52)
   and [historical target](https://github.com/tsoniclang/tsonic-javascript/tree/ef5b8df65345deaf6440e1c672035b8addc502e4)
   build the original compiler with TypeScript and their original npm locks.
2. The [release frontend](https://github.com/tsoniclang/tsonic/tree/e516cbedfe41079f86e44dccb8473f5392f4ded5)
   and [release target](https://github.com/tsoniclang/tsonic-javascript/tree/2d2cfb5fad10942e4f2091e89132cffcbf380807)
   use that compiler to produce the 0.2.0 files. This pair also contains
   the historical archive writer.

Start in the historical frontend directory. Stop at the first failed command.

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
node "$release/scripts/pack-bootstrap.mjs" .temp/two .temp/bootstrap-js-1.json.gz
export TSONIC_BOOTSTRAP="$PWD/.temp/bootstrap-js-1.json.gz"
echo "ba96237abfe7fb048567e10c7e2e931439a250bd04e47c6390f42e44230370e5  $TSONIC_BOOTSTRAP" | sha256sum -c -
```

The historical run reproduced the 421,446-byte archive exactly. Only
the release checkout reads that format. Build the second pair and stage
the npm release with the [two original metadata files](https://github.com/tsoniclang/tsonic-javascript/tree/main/docs/recovery/0.2.0).
The private source package has different metadata.

```sh
cd "$release"
node scripts/build.mjs
cd ../tsonic-javascript
npm ci --ignore-scripts
node scripts/build.mjs
stage=$(mktemp -d "$PWD/.temp/npm.XXXXXXXX")
metadata="$current/../tsonic-javascript/docs/recovery/0.2.0"
mkdir "$stage/examples"
cp examples/tick.ts "$stage/examples/"
cp -R dist "$stage/"
chmod 755 "$stage/dist/driver.js"
cp "$metadata/manifest.json" "$stage/package.json"
cp "$metadata/README.md" "$stage/"
{ cat LICENSE; printf '\n'; cat ../tsonic/spec/LICENSE.md; } > "$stage/LICENSE"
cd "$stage"
npm pack --silent
export TSONIC_BOOTSTRAP="$stage/tsonic-javascript-0.2.0.tgz"
cd "$current"
node scripts/bootstrap.mjs
```

This recovery reproduced every byte of the 0.2.0 tarball. The last
command verifies it against the current SHA-512 lock before extraction.
Keep the variable set to use these bytes for subsequent builds.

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
project. The first and last calls checked 202 modules, 6,843 declarations and
3,750 entries. The middle call changed one return expression in a private
copy of [`fits`](../../src/model/range.ts). The checker rejected the
unsigned width where a boolean was required. The script verifies `BODY02`
at the modified expression, that it is the only diagnostic and that the
rejected outcome exposes no program. All three commands exit successfully
when their assertions hold.

## Build and verify the linked compiler

Use a matched pair of sibling checkouts. Start in `tsonic`. To build
offline, keep the verified `TSONIC_BOOTSTRAP` path exported in both
checkouts. The linked build takes its frontend sources and build functions
from the local package.

```sh
node scripts/build.mjs
cd ../tsonic-javascript
npm ci --ignore-scripts
node scripts/build.mjs
work=$(mktemp -d "$PWD/.temp/rebuild.XXXXXXXX")
node ../tsonic/scripts/frontend-project.mjs "$work/input"
node scripts/verify-platform.mjs "$work/input" "$work/runtime"
node scripts/build-frontend.mjs "$work/input" "$work/runtime" "$work/one" --target
diff -qr dist/compiler "$work/one"
node scripts/check-frontend.mjs "$work/input" "$work/one" --target "$work/two"
diff -qr "$work/one" "$work/two"
```

The npm compiler applies the [constant sharing rule](compiler-source.md#when-a-constant-can-be-shared)
on the first build. Both `diff` commands should be silent.

For the full suites, use Linux x64 with GNU tar available for the
malformed archive fixture. Run `npm ci --ignore-scripts` and `npm test`
in a clean frontend checkout, then in its sibling target checkout. TypeScript
checks client types and reads test declarations. The frontend and target
bodies are built with the pinned compiler. Use the [pixel reader](../examples/inspect.mjs)
to inspect one project directly.

## Current compiler

| Stage | Checked modules | Declarations | Entries | Emitted ESM modules |
| --- | ---: | ---: | ---: | ---: |
| Standalone source check | 202 | 6,843 | 3,750 | — |
| Frontend with its public bridge | 204 | 6,894 | 3,811 | 183 |
| Frontend and JS target | 236 | 7,383 | 4,066 | 211 |

The linked compiler selects 102 provider bindings. Its 211 modules,
manifest and 15 provider files make 227 files. All 227 matched from
`dist/compiler` through three successors. The manifest SHA-256 remains
`12f3e26d0c82025f9ce25893beaa6224c9a1d2dc3245baba5eb2968042622b83`.

### Why the distribution digests changed

The table records the switch to the npm bootstrap, before the string
escape and return checks. The historical compiler built the 0.2.0
package. That package can share immutable comparison arguments, so
rebuilding the same sources with it exposed the optimization in the
first output.

| Output | Changed modules | Shared constants | Argument sites | Distribution SHA-256 prefix, old → new |
| --- | ---: | ---: | ---: | --- |
| Frontend | 116 | 2,012 | 3,262 | `4bad845ef5aa` → `b6fff1596196` |
| Linked | 122 | 2,127 | 3,420 | `929150dd50aa` → `5f65cb2c56ad` |

Replacing every reference with its original inline expression and
removing the constant declarations recovered the previous modules byte
for byte. Both manifests, the platform files, declarations, entry points
and CLI helpers stayed identical. The two `dist/build.json` receipts
record new distribution hashes and new source hashes for the changed
bootstrap files and target pin.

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
original starting compiler. The archived compiler itself stays unchanged.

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

For offline builds, keep the tarball variable set. Start in a fresh frontend tree.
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

Follow the target's [clean directory inventory](https://github.com/tsoniclang/tsonic-javascript/blob/main/docs/rebuild.md#without-a-checkout) to copy `input`, the first self-build as `emitted`, the portable target source, the runtime manifest and the small set of Node file and project scripts. The only required `dist` file there is the filesystem publisher. The compiler reads the `.ts` inputs as data.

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

[← Example catalog](../examples/README.md) · [Verification and limits →](verification.md)
