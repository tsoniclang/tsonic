# Tsonic for JavaScript

The JavaScript compiler checks Tsonic programs and writes ES modules, source maps
and a manifest. Node runs the modules. For a library, the compiler also writes
TypeScript declarations for the selected exports.

Use Node 26.13.1 or later. See the [installation guide](../../docs/handbook/start/install.md)
for supported build hosts.

## Build and test

From the repository root, install the development tools and build both compiler components.

```sh
npm ci --ignore-scripts
npm --prefix compilers/shared ci --ignore-scripts
npm --prefix compilers/shared run build
cd compilers/js
npm ci --ignore-scripts
npm run build
```

From `compilers/js`, run `npm test` for a fresh build and the JavaScript tests.
The native interface fixtures use a C compiler named `cc`.
Run `npm run test:self` separately for the [self-build comparison](docs/rebuild.md#the-command).

## Run a project

Install `@tsonic/javascript` in the project. The command resolves its driver
and platform dependencies from that installation, even when you run a
compiler from another directory. In a project whose `tsonic.json` selects
`js`, replace the path below with the path to this checkout.

```sh
compiler=/path/to/tsonic/compilers/js/dist/start.mjs
node "$compiler" check
node "$compiler" build
node out/js/start.mjs
```

The last command starts an application with the default output directory.
For library exports and the worker setting see the [JavaScript build guide](../../docs/handbook/javascript/build.md).

Install `@tsonic/globals-js` for `js:` modules and `@tsonic/node-js` for
`node:` modules. For a relative JavaScript import, supply a matching
declaration or [bind an authored operation](docs/handbook/javascript-imports.md#declaring-a-native-operation-in-tsonic).

## Compiler contracts

The [design](design/HLD.md) describes the checked program, emitted representations
and runtime dependencies. [Thread delivery](design/hld/05-tasks-and-threads.md#10-threads)
depends on the selected executor and the native providers available to the project.

## License

See [LICENSE](LICENSE).
