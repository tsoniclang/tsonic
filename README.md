# Tsonic

Tsonic compiles TypeScript into target-native source projects.

The complete C# and Rust manuals, references, architecture, and certification
documentation live in [`docs/`](docs/README.md).

The install instructions below describe the published CLI. The Keel Host on this
branch stops at its in-process translation result; it does not yet drive the C#
pack or report a native build result.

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
TypeScript source
  -> TSTS parse/bind/check/finalized extension facts
  -> Tsonic host project orchestration
  -> Target pack planner and target AST
  -> Target printer writes source/project artifacts
  -> Target toolchain owns build/publish/native output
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

- TSTS diagnostics stop target emission for that target.
- Target backends consume TSTS checker queries and finalized extension facts; they do not redo TypeScript inference or narrowing.
- `outDir` is compiler-owned generated output. A successful build publishes one complete staged tree and replaces the previous tree atomically.
- A build with errors or an incomplete artifact set leaves the last successfully published `outDir` unchanged.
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

TSTS records the exact selected typed-location operations. Each target first
converts those neutral facts into one target-owned operation or rejection.
Only that target-owned model reaches its planner and printer. For C#, the
example becomes closed `Location<int>` operations; Rust, Python, and GPU must
either define their own exact operation or reject it without matching the
public marker spelling.

Target-flavoured aliases remain in their target modules. C# owns
`out`/`ref`/`inref`, `defaultof`, `ptr`, and `fnptr`; Rust owns explicit
`Ref`/`Mut` lifetime-bearing types and `ref`/`mut`/`load`/`store` operations.
Neutral `sharedborrow`, `mutableborrow`, and `move` remain
`@tsonic/core/lang.js` exports.
