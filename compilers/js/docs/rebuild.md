# Rebuilding the compiler

Build `tsonic` and this repository first, as the [README](../README.md#build-and-test) says. From the target
repository, choose fresh output directories and run the following commands.

```sh
mkdir -p .temp
node ../tsonic/scripts/frontend-project.mjs .temp/input
node scripts/platform/verify.mjs .temp/input .temp/runtime
node scripts/compiler/build-frontend.mjs .temp/input .temp/runtime .temp/first --target
node scripts/compiler/check-frontend.mjs .temp/input .temp/first --target .temp/second
diff -qr .temp/first .temp/second
```

The compiler in `dist` writes `.temp/first`. It has the frontend and this backend without the command, so it has fewer modules than
`dist/compiler`. From then on each compiler must write the same files as the one before.

`.temp/input` has the source of the frontend and, in `project.json`, the functions without a body with their names and rules.
The scripts add the source of this repository. Each step loads the platform files in a fresh Node process and compares their digests, the exported
names and the number of arguments. A file that prints
nothing when it is loaded can still do something, so `runtime/node.json` has the digests of the reviewed files only.

Use `node scripts/compiler/check-frontend.mjs .temp/input dist/compiler` to check
the frontend. Adding `--target` without a destination
checks the combined compiler without emitting files.

## The command

`dist/compiler` is one program: the command `tsonic-js`, the frontend and this backend. `npm run build` makes it in two steps.
The released compiler 0.2.0 compiles the frontend and the backend into a folder in `.temp`, and that compiler writes `dist/compiler`.

The command can build itself from the same sources, which one script writes as an ordinary package. The first result moves to a
folder at the same depth, because the output has relative paths to the native files. It is a library, so a file that calls its
`main` is needed: a copy of `dist/start.mjs` that names the module in `out/first`.

```sh
node scripts/command-package.mjs .temp/command
cd .temp/command
node ../../dist/start.mjs build
mv out/js out/first
sed 's#./compiler/#./first/#' ../../dist/start.mjs > out/start.mjs
node out/start.mjs build
diff -r out/first out/js
```

`test/command/command-js.test.mjs` does the same, and compares the modules with those in `dist/compiler`.

## Without a checkout

Copy these into a fresh directory: `.temp/input` as `input`, `.temp/first` as `emitted`, the folders `src`,
`scripts` and `runtime` of this repository, and a `package.json` with `{"type":"module","private":true}`. No package,
no TypeScript and no compiler other than `emitted` is needed.

```sh
node scripts/compiler/check-frontend.mjs input emitted --target rebuilt
diff -qr emitted rebuilt
node scripts/compiler/check-frontend.mjs input rebuilt --target repeated
diff -qr rebuilt repeated
```

The comparison works on Linux x64 with one version of Node. The [guide of the frontend](https://github.com/tsoniclang/tsonic/blob/main/docs/guide/rebuild.md#recover-the-archive) says how to recover the starting compiler.
