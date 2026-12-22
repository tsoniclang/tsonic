# Tsonic

Tsonic is a strict language with TypeScript syntax, fixed-width numbers and explicit ownership. Its frontend checks an in-memory source project and returns a read-only program. The [JavaScript package](https://github.com/tsoniclang/tsonic-javascript) links the same frontend and an emitter into one compiler for Node ESM applications and libraries.

**[Compiler guide](docs/README.md)** · [First project](docs/examples/README.md) · [19 example projects](docs/guide/examples.md) · [Language specification](spec/current/README.md) · [Rebuild evidence](docs/guide/rebuild.md)

## Compile your first library

In an empty directory, install the prebuilt JavaScript compiler and try
the mutable pixel example. Use Node 22.18, 24.24 or 26.13, or a later
release of the same major version.

```sh
npm install --save-dev @tsonic/javascript@0.2.0
cp node_modules/@tsonic/javascript/examples/tick.ts tick.ts
npx tsonic-js --out out/pixel --library tick.ts --export tick
```

The [caller](https://github.com/tsoniclang/tsonic-javascript#call-your-first-library)
reads `out/pixel/manifest.json` and prints `42 42`. The same package
provides the checking and emission APIs. A normal install needs no
source checkout or starting compiler.

## A write through a parameter

```ts
export class Pixel {
    red: int32;
    constructor(red: int32) { this.red = red; }
}

function advance(target: mut<int32>): void {
    target += 1;
}

export function tick(pixel: mut<Pixel>): int32 {
    advance(pixel.red);
    return pixel.red;
}
```

The caller owns the pixel. The helper changes its red field in place. Follow this example from the [complete source](docs/examples/tick.ts) through [frontend inspection](docs/examples/inspect.mjs) to the [generated JavaScript](docs/examples/README.md#3-emit-a-library) and [Node caller](docs/examples/call.mjs).

## Check a program from the frontend checkout

Use Node 26.13.1 on Linux x64 for the compiler build. The build downloads
and verifies the [starting compiler](docs/guide/rebuild.md#starting-compiler).
For offline use, set `TSONIC_BOOTSTRAP` to the downloaded npm tarball.
The resulting package runs without the archive or any compiler dependencies.

```sh
node scripts/build.mjs
node docs/examples/inspect.mjs
```

This one-file application prints `main Void`.

```js
import * as host from "@tsonic/host";

const key = host.moduleKey("demo", "entry.ts");
const bytes = new TextEncoder().encode("export function main(): void {}");
const file = host.projectSource(key, "entry.ts", "src/entry.ts", bytes, null);
const limits = host.projectLimits(8, 65536, 10000, 20, 256, 1000000, 256, 10000, 64, 1000000);
const input = host.application(key, [file], [], limits, true);
const result = host.checkSource(input);
if (host.outcomeKind(result) === "Accepted") {
    console.log(host.entryName(result, 0), host.entryResult(result, 0));
}
```

The [frontend reference](docs/guide/frontend.md) explains library roots, module mappings, the four possible outcomes and how a target finds a selected operation in its concrete context.

## Explore the compiler

| Topic | Guide |
| --- | --- |
| Source language | [Values, numeric conversions, union narrowing and loops](docs/guide/language.md) · [String escapes and multiline returns](docs/guide/language.md#try-both-rules) |
| Type system | [Overloads, generics, interfaces, operators, specialization and fixed arrays](docs/guide/types.md) |
| Storage | [Borrowing, moves, returned locations, views and captures](docs/guide/ownership.md) |
| Lifetime | [Cleanup, errors, sharing, concurrency and deferred work](docs/guide/resources.md) |
| Node output | [Emitter, manifest and calling conventions](docs/guide/javascript.md) · [External providers](docs/guide/providers.md) |
| Implementation | [Source organization review](docs/architecture/source-review.md) · [Module contracts](spec/current/MODULES.md) |

## Export the portable frontend

Choose a new destination under an existing directory.

```sh
mkdir -p .temp
node scripts/frontend-project.mjs .temp/frontend-input
```

The exporter writes the portable source inventory, library roots and external declarations in `src/` and `project.json`, plus the typed input bridge in `input.ts`. The [compiler rebuild](docs/guide/rebuild.md) shows how to combine these inputs with the target, verify its runtime and reproduce the compiler.

**JavaScript verification.** The emitted compiler reproduced all 227 files through three clean rebuilds. See [how the compiler uses Tsonic](docs/guide/compiler-source.md). The seed and rebuilt compiler agreed on 98 emitted projects, 31 refusals and 125 executions. See the [52 cases and limits](docs/guide/verification.md) and [delivery plan](spec/current/PLAN.md#javascript-build-status). The historical TypeScript build supplies the independent comparison.

## Build and test

Use `npm ci --ignore-scripts` for client type checking and the tests. `npm test`
builds the compiler with Tsonic, compiles the test readers, checks the
TypeScript clients with `tsc --noEmit` and runs Node's test runner.
`npm pack` checks the source and output digests before packaging.
The [verification contract](spec/current/TESTING.md) covers both the
compiler and its installed consumers.

## Layout

| Path | Responsibility |
| --- | --- |
| [project](src/project/) and [model](src/model/) | Input admission, contracts, diagnostics and resource accounting |
| [syntax](src/syntax/) and [binding](src/binding/) | Parse the source and resolve modules, names and declarations |
| [types](src/types/), [signatures](src/signatures/) and [check](src/check/) | Decide types, calls, control flow and storage access |
| [evaluate](src/evaluate/) | Execute required computations under explicit budgets |
| [checked](src/checked/) | Publish checked facts and validate program-owned references |
| [platform](src/platform/) | Implement portable text, number and storage operations |
| [test](test/) | Exercise source decisions and package boundaries |

[Engineering policy](docs/architecture/workspace-agent-policy.md) · [License](spec/LICENSE.md)
