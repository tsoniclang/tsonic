# Rebuilding the compiler

Start with the [checkout build](../README.md#build-and-test). Run these commands
from `compilers/js`. Use a fresh directory for each comparison.

## Frontend and emitter

```sh
mkdir -p .temp
work=$(mktemp -d .temp/rebuild.XXXXXX)
node ../shared/scripts/frontend-project.mjs "$work/input"
node build/platform/verify.mjs "$work/input" "$work/runtime"
node build/compiler/build-frontend.mjs "$work/input" "$work/runtime" "$work/first" --target
node build/compiler/check-frontend.mjs "$work/input" "$work/first" --target "$work/second"
diff -qr "$work/first" "$work/second"
```

The exporter writes the frontend sources and `project.json`. The platform
check uses the reviewed files in [runtime/node.json](../runtime/node.json).
The build adds the JavaScript emitter and writes the first compiler. That compiler
writes the second one. An empty diff means the file names and bytes agree.

To check the frontend alone with an existing build, use
`node build/compiler/check-frontend.mjs "$work/input" dist/compiler`.
Add `--target` to check the emitter too. Supplying a new directory after
`--target` requests output.

## The command

`npm run build` compiles the frontend and emitter, then uses them to write
the combined command in `dist/compiler`. The package entry point is
`dist/start.mjs`.

```sh
npm run test:self
```

[The self-build test](../test/self/self.test.mjs) creates a command package in
a temporary folder, builds it with the installed command and builds it again
with each of two successive generations. It compares the generated files and
links, then checks the modules against the installed compiler with the source
locations normalized. Set `TSONIC_JS_NATIVE` to the path of a native compiler
executable to compare its output as well.

The [repository rebuild guide](../../../docs/guide/rebuild.md) describes
the starting compiler and the files required to recover its archive.
