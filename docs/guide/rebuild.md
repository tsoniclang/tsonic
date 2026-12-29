# Rebuilding the compiler

[Documentation](../README.md) / [Checking](verification.md)

A released Tsonic compiler builds this one. The frontend builds on its own. The JavaScript package adds its own sources
and publishes one compiler with the command `tsonic-js`.

## Starting compiler

Use Linux x64 and Node 26.13.1 to rebuild the compiler. Running the
prebuilt [JavaScript package](https://www.npmjs.com/package/@tsonic/javascript/v/0.2.0)
requires no rebuild.

In `compilers/shared`, run `node scripts/build.mjs`. With
`TSONIC_BOOTSTRAP` unset the builder downloads the
[0.2.0 tarball](https://registry.npmjs.org/@tsonic/javascript/-/javascript-0.2.0.tgz)
directly from npm. It keeps the file in `.temp/bootstrap` and checks it each
time, so a second build and the tests do not download it again. The
frontend build needs no npm install or target checkout. The [lock](../../compilers/shared/bootstrap/lock.json) pins its 437,603 bytes,
SHA-512 integrity, source revisions and host. To build offline, save the
same tarball outside `dist` and select it explicitly.

```sh
export TSONIC_BOOTSTRAP=/absolute/path/tsonic-javascript-0.2.0.tgz
node scripts/build.mjs
```

Run `node scripts/bootstrap.mjs` to check the starting compiler and
platform on their own. Both commands check the compressed bytes before
expansion and validate all 238 paths in memory. Only 227 regular files
from `package/dist/compiler/` are written. The [reader](../../compilers/shared/bootstrap/tar.mjs)
accepts the short ustar paths of this release. Missing, extra, repeated
or linked entries fail. An unavailable download or a bad local file
stops the build and leaves the previous `dist` intact. The two sources
never substitute for each other.

The builder checks sources from the [ordered inventory](../../compilers/shared/bootstrap/sources.mjs)
and [host contracts](../../compilers/shared/bootstrap/declarations.mjs). It verifies the
Node operations, including the current [provider entry](../../compilers/shared/bootstrap/node.mjs),
before emitting the package. After a successful build `dist/index.js`
exports the public calls and `dist/compiler/` contains the emitted files,
their manifest and the Node providers. The build stages fresh files under
`.temp/` and preserves any previous `dist` there. The installed compiler
runs without the archive, TypeScript or a source checkout.

### Recover the archive

The recovery uses **two separate pairs** of sibling checkouts, each named
`tsonic` and `tsonic-javascript`. Use Linux x64, Node 26.13.1 and npm 11.20.0.
Set `current` to the absolute path of `compilers/shared` and `release`
to the absolute path of the second pair's frontend directory. The current JavaScript compiler is in `compilers/js`.

1. The [historical frontend](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52)
   and [historical target](https://github.com/tsoniclang/tsonic/tree/main/compilers/js) at its original revision `ef5b8df65345deaf6440e1c672035b8addc502e4`
   build the original compiler with TypeScript and their original npm locks.
2. The [release frontend](https://github.com/tsoniclang/tsonic/tree/e516cbedfe41079f86e44dccb8473f5392f4ded5)
   and [release target](https://github.com/tsoniclang/tsonic/tree/main/compilers/js) at its original revision `2d2cfb5fad10942e4f2091e89132cffcbf380807`
   use that compiler to produce the 0.2.0 files. This pair also contains
   the historical archive writer.

The repository of the JavaScript compiler was called `tsonic-javascript` then, and the scripts of these commits look for a folder with
this name. Start in the historical frontend directory. Stop at the first failed command.

```sh
npm ci --ignore-scripts
npm run build
cd ../tsonic-javascript
npm ci --ignore-scripts
npm run build
mkdir -p .temp
node ../shared/scripts/frontend-project.mjs .temp/input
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
the npm release with the [two original metadata files](https://github.com/tsoniclang/tsonic/tree/main/compilers/js/docs/recovery/0.2.0).
The private source package has different metadata.

```sh
cd "$release"
node scripts/build.mjs
cd ../tsonic-javascript
npm ci --ignore-scripts
node scripts/build.mjs
stage=$(mktemp -d "$PWD/.temp/npm.XXXXXXXX")
metadata="$current/../js/docs/recovery/0.2.0"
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

After the build, run this command. No backend is needed.

```sh
node --test test/program/entry/sources.test.mjs
```

The first test checks the sources of the frontend with the compiler in `dist`. The second one changes one return
expression in a copy of [`base/order/range.ts`](../../compilers/shared/src/base/order/range.ts). The compiler must refuse it with `BODY02` at this
expression, and with nothing else.

## Build the compiler with itself

The [low-level design](../../compilers/shared/design/legacy/lld/10-self-build.md) says which generations there are and which must be equal.
Start in `compilers/shared` in the same checkout.

```sh
node scripts/build.mjs
cd ../../libs/modules/node/js
npm ci --ignore-scripts
cd ../../../../compilers/js
npm ci --ignore-scripts
npm run build
mkdir -p .temp
node ../shared/scripts/frontend-project.mjs .temp/input
node build/platform/verify.mjs .temp/input .temp/runtime
node build/compiler/build-frontend.mjs .temp/input .temp/runtime .temp/first --target
node build/compiler/check-frontend.mjs .temp/input .temp/first --target .temp/second
node build/compiler/check-frontend.mjs .temp/input .temp/second --target .temp/third
diff -qr .temp/first .temp/second
diff -qr .temp/second .temp/third
```

`npm run build` in `compilers/js` also builds the command: the frontend, [`command`](../../cli/command/src) and the backend as one
program in `dist/compiler`, which `dist/start.mjs` starts. The command can build itself from the same sources. The
[guide of the backend](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/docs/rebuild.md#the-command) has the commands.

The [exporter](../../compilers/shared/scripts/frontend-project.mjs) writes the sources of the frontend and the declarations of its external
functions. Use new folders for each run. The backend has a [list of the files](https://github.com/tsoniclang/tsonic/blob/main/compilers/js/docs/rebuild.md#without-a-checkout)
for a rebuild without the repositories and without any installed package.

To build without a network, set `TSONIC_BOOTSTRAP` as described above for both builds.
