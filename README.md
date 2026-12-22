# Tsonic

Tsonic is a strict language with TypeScript syntax, fixed-width numbers and explicit ownership. Its frontend checks an in-memory source project and returns a read-only program. The independent [JavaScript target](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/README.md) turns that program into a Node ESM application or library.

**[Compiler guide](docs/README.md)** · [First project](docs/examples/README.md) · [19 example projects](docs/guide/examples.md) · [Language specification](spec/current/README.md) · [Rebuild evidence](docs/guide/rebuild.md)

## A write through a parameter

```ts
function advance(target: mut<int32>): void {
    target += 1;
}

export function tick(pixel: mut<Pixel>): int32 {
    advance(pixel.red);
    return pixel.red;
}
```

The caller owns the pixel. The helper changes its red field in place. Follow this example from the [complete source](docs/examples/tick.ts) through [frontend inspection](docs/examples/inspect.mjs) to the [generated JavaScript](docs/examples/README.md#3-emit-a-library) and [Node caller](docs/examples/call.mjs).

## First checked program

Use Node 22.18 or newer. The frontend builds on its own and has no runtime package dependencies.

```sh
npm ci --ignore-scripts
npm run build
node docs/examples/inspect.mjs
```

The public API is [`@tsonic/host`](src/index.ts). This minimal client supplies one application root, its UTF-8 bytes and explicit resource budgets.

```js
import {
    Accepted, EvaluationLimits, ModuleKey, ProjectLimits,
    ProjectRoot, SourceInput, SourceProject, checkSource
} from "@tsonic/host";

const key = new ModuleKey("app", "entry");
const bytes = new TextEncoder().encode("export function main(): void {}");
const file = new SourceInput(key, "entry.ts", "src/entry.ts", bytes);
const limits = new ProjectLimits(8, 65536, 10000, 20, 256, 1000000, 256,
    new EvaluationLimits(10000, 64, 1000000));
const input = new SourceProject(ProjectRoot.application(key), [file], [], limits);
const result = checkSource(input);
if (result.kind() === Accepted) {
    const program = result.program();
    const entry = program.entry(program.root().entry()).value();
    console.log(entry.name(), program.type(entry.resultType()).value().kind());
}
```

The [frontend reference](docs/guide/frontend.md) explains library roots, module mappings, the four possible outcomes and how a target finds a selected operation in its concrete context.

## Explore the compiler

| Topic | Guide |
| --- | --- |
| Source language | [Values, numeric conversions, union narrowing and loops](docs/guide/language.md) |
| Type system | [Overloads, generics, interfaces, operators, specialization and fixed arrays](docs/guide/types.md) |
| Storage | [Borrowing, moves, returned locations, views and captures](docs/guide/ownership.md) |
| Lifetime | [Cleanup, errors, sharing, concurrency and deferred work](docs/guide/resources.md) |
| Node output | [Emitter, manifest and calling conventions](docs/guide/javascript.md) · [External providers](docs/guide/providers.md) |
| Implementation | [Source organization review](docs/architecture/source-review.md) · [Module contracts](spec/current/MODULES.md) |

## Export the portable frontend

After a production build, choose a new destination under an existing directory.

```sh
mkdir -p .temp
node scripts/frontend-project.mjs .temp/frontend-input
```

The exporter writes the portable source inventory, library roots and external declarations in `src/` and `project.json`, plus Node primitives in `platform/`. The [compiler rebuild](docs/guide/rebuild.md) shows how to combine these inputs with the target, verify its runtime and reproduce the compiler.

**JavaScript verification.** The emitted compiler reproduced all 226 files through three clean rebuilds. The seed and rebuilt compiler agreed on 98 emitted projects, 31 refusals and 125 executions. See the [52 cases and limits](docs/guide/verification.md) and [delivery plan](spec/current/PLAN.md#javascript-build-status). The seed remains available.

## Build and test

Run `npm ci`, `npm run build` and `npm pack` in a clean checkout to create
a local package. Packing checks that each source module has a JavaScript
file and declaration in `dist/` and rejects extra files. This catches
output left behind by a rename. Build again after edits because the
inventory check compares names only.

`npm test` builds the implementation, checks test clients against emitted declarations and runs the unit and architecture tests. See the [verification contract](spec/current/TESTING.md) and [source inventory review](docs/architecture/source-review.md#evidence-and-open-work).

## Layout

| Path | Responsibility |
| --- | --- |
| [project](src/project/) and [model](src/model/) | Input admission, contracts, diagnostics and resource accounting |
| [syntax](src/syntax/) and [binding](src/binding/) | Parse the source and resolve modules, names and declarations |
| [types](src/types/), [signatures](src/signatures/) and [check](src/check/) | Decide types, calls, control flow and storage access |
| [evaluate](src/evaluate/) | Execute required computations under explicit budgets |
| [checked](src/checked/) | Publish checked facts and validate program-owned references |
| [platform](src/platform/) | Supply the seed's typed text, number, identity and storage operations |
| [test](test/) | Exercise source decisions and package boundaries |

[Engineering policy](docs/architecture/workspace-agent-policy.md) · [License](spec/LICENSE.md)
