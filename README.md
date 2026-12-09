# Tsonic

Tsonic compiles TypeScript into target-native source projects.

The complete C# and Rust manuals, references, architecture, and certification
documentation live in [`docs/`](docs/README.md).

The install instructions below describe the published CLI. The Keel Host on this
branch exposes an in-process handoff for a completed translation. Scoped tests
execute generated C#, but the installed C# session and the production CLI build
path have not been accepted on this branch.

In-process, `compilePreparedTarget(request, withSession)` captures the selected
options before opening the target. The session supplies source inputs; Host
checks them and invokes `handoff(program, options)` only on success, with the
same options that configured the session. Target setup and input capture share
one invocation budget. Use `analyzeHostProgram` for prepared analysis without
opening an emitting session.

Start with one command:

```sh
npm create tsonic@latest hello -- --target csharp
```

Use `--target rust` for Rust. The
[installation and first-project guide](docs/manual/get-started.md) covers native
toolchain requirements, the generated project, JavaScript surfaces, Node
capabilities, source generation, and native builds.

The active architecture is:

- TSTS owns TypeScript parsing, binding, checking, flow, narrowing, contextual typing, generic inference, overload resolution, and extension facts.
- Tsonic owns project orchestration, target selection, source generation, artifact layout, and target toolchain handoff.
- Target packs own provider semantics, target AST planning, target source printing, runtime references, and target-native project/toolchain integration.

NativeAOT is a supported C# target outcome through normal .NET project configuration. It is not the generic compiler architecture.

## Flow

```text
Project, TypeScript source and selected pack contributions
  -> TSTS source check
  -> Host selects source operations, storage and control
  -> Selected pack consumes completed selections and renders native artifacts
  -> Driver commits compiler-owned output
  -> Only on build: driver invokes the selected native tool and reports its result
```

## Existing projects

`tsonic.json`:

```json
{
  "entryPoint": "index.ts",
  "rootFiles": ["index.ts", "unreferenced-module.ts"],
  "rootDir": "src",
  "outDir": "out",
  "targets": [
    {
      "id": "csharp",
      "options": {
        "namespace": "Example.Generated",
        "assemblyName": "ExampleGenerated",
        "targetFramework": "net10.0",
        "publishAot": true,
        "properties": {
          "LangVersion": "preview"
        }
      }
    }
  ]
}
```

`src/index.ts`:

```ts
import type { int } from "@tsonic/csharp/types.js";

export function add(left: int, right: int): int {
  return left + right;
}
```

Build:

```sh
npx --no-install tsonic build --project tsonic.json
dotnet build out/csharp/ExampleGenerated.csproj
```

## Architecture rules

- An original source error on a demanded input stops emission; loading a dependency does not execute every body in it.
- The Host owns SDK queries and source selections. The selected pack contributes declarations before checking and consumes completed decisions for emission, not a live checker.
- The driver stages and commits the compiler-owned generated set, preserving user-owned configuration and unrelated files. An unsuccessful source commit cannot publish a partial set.
- Emit-only reports committed sources, not a native verdict. A failed native build reports any source commit separately and cannot be reported as a new successful build.
- C# source rendering is AST-only: planner builds `Csharp*` AST nodes, and only the C# printer turns those nodes into C# text.
- Target-specific behavior lives in target packs. Generic host and target API packages do not know C# or .NET semantics.
- Unsupported semantics produce deterministic diagnostics instead of fallback guesses.

## Neutral source semantics

`@tsonic/core` owns target-neutral source meaning. Target packs may expose
native aliases, but generic source code uses one canonical target-neutral
catalog:

| Contract | Neutral source spelling |
| --- | --- |
| Typed mutable location | `Pointer<T>` |
| Function pointer type | `FunctionPointer<T>` |
| Write-only argument | `writeonlyref(value)` |
| Read/write argument | `readwriteref(value)` |
| Read-only argument | `readonlyref(value)` |
| Shared borrow | `sharedborrow(value)` |
| Mutable borrow | `mutableborrow(value)` |
| Move | `move(value)` |
| Default value | `defaultvalue<T>()` |
| Existing location | `addressof(storage)` |
| Fresh location | `allocateptr<T>(initial)` |
| Location read | `loadptr(pointer)` |
| Location write | `storeptr(pointer, value)` |
| Location identity | `equalptr(left, right)` |

For example:

```ts
import {
  addressof,
  equalptr,
  loadptr,
  storeptr,
} from "@tsonic/core/lang.js";
import type { int32, Pointer } from "@tsonic/core/types.js";

export function increment(pointer: Pointer<int32>): void {
  storeptr(pointer, loadptr(pointer) + 1);
}

let value: int32 = 1;
const pointer = addressof(value);
increment(pointer);
const stillTheSameLocation = equalptr(pointer, addressof(value));
```

The Host selects the location operations from the SDK's qualified source
associations. The pack renders the selected location and its native access;
the marker spelling alone is not authority to choose a representation.

Target-flavoured aliases remain in their target modules. C# owns
`out`/`ref`/`inref`, `defaultof`, `ptr`, and `fnptr`; Rust owns explicit
`Ref`/`Mut` lifetime-bearing types and `ref`/`mut`/`load`/`store` operations.
Neutral `sharedborrow`, `mutableborrow`, and `move` remain
`@tsonic/core/lang.js` exports.
