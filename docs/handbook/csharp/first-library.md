---
title: "Export a function"
description: "Select a function for a C# caller and find its public name in the build manifest."
spec: ["../../cli/command/design/21-command.md", "LANGUAGE.md", "BOUNDARIES.md"]
---

## Write an exported function

Create a folder called `postage`. Follow [the build setup](build.md) there
with one change. Create a managed class library instead of a console application.

```sh
dotnet new classlib -n postage -o . -f net11.0
```

Remove `Class1.cs`. Add the SDK properties and npm source exclusion to
`postage.csproj`. Leave `PublishAot` off for this managed library.

Install Tsonic and its backend in the package root.

```sh
npm init -y
npm install --save-dev tsonic @tsonic/csharp
dotnet restore
```

Create `src/main.ts`. Postage costs 75 cents per box plus a single
25-cent handling fee. A total outside the range of `uint32` is an error.

The function `weigh` takes a record. The caller can ask for a price
synchronously with `charge` or await `quote`.

```ts {file="main.ts" target="csharp" result="compiles"}
import { add, multiply } from "common:checked";

export function charge(boxes: uint32): uint32 {
    return add(multiply(boxes, 75), 25);
}

export async function quote(boxes: uint32): Task<uint32> {
    return charge(boxes);
}

export type Row = { grams: uint32 };

export function weigh(row: Row): uint32 {
    return row.grams;
}
```

## Select the function

Save these settings as `tsonic.json`. A Tsonic `export` lets other
Tsonic files import each declaration. The `exports` setting selects
functions for calls from C#. Use a path relative to the package root. Do not
set `main` in a library.

```json
{
    "name": "postage",
    "targets": {
        "csharp": {
            "exports": { "src/main.ts": ["charge", "quote", "weigh"] }
        }
    }
}
```

## Build the library

```sh
npx tsonic check
npx tsonic build
dotnet build -c Release
```

Open `out/csharp/manifest.json`. For a library `start` is null.
The `exports` row for `weigh` gives its declaring `type` and `method`.
It belongs to `main` in the generated `Tsonic.Exports.Package_…`
namespace. The [package namespace](native-files.md#derive-the-package-namespace)
for native files you write is separate.

The `types` row for `Row` gives the field name and its CLR type.
The [C# caller](embedding.md) reads the namespace and dispatcher name
from this manifest.
