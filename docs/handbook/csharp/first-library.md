---
title: "Export a function"
description: "Select a Tsonic function for a C# caller and find it in the manifest."
spec: ["lld/21-command.md", "lld/13-modules.md", "BOUNDARIES.md"]
---

## Write an exported function

Use a fresh folder with [the tools for C#](build.md). A library provides functions to another program. There is no starting function called `main`.

Save this file as `src/postage.ts`. It charges 75 cents per box and a single handling fee of 25 cents.

```ts sketch
export function charge(boxes: uint32): uint32 {
    return checked(boxes * 75 + 25);
}
```

## Select the function

In `tsonic.json`, omit the application entry and name the functions the host will call. The source declaration makes `charge` available to other Tsonic files. This table also selects it for the host.

```json
{
    "name": "postage",
    "targets": {
        "csharp": {
            "exports": { "src/postage.ts": ["charge"] }
        }
    }
}
```

## Build the library

Run the commands in the project folder after preparing the [platform dependencies](libraries.md).

```sh
npx tsonic check
npx tsonic build
```

Build the managed library with `dotnet build out/csharp/Tsonic.Library.csproj -c Release`. Publish the consuming application to create a native executable. Read `out/csharp/manifest.json` for the [host call](embedding.md). The `checked` calculation can fail, so the caller must handle overflow.
