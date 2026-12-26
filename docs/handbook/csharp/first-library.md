---
title: "Export a function"
description: "Select a function for a C# caller and find its public name in the build manifest."
spec: ["lld/21-command.md", "lld/13-modules.md", "BOUNDARIES.md"]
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

Create `src/postage.ts`. Postage costs 75 cents per box plus a single
25-cent handling fee. A total outside the range of `uint32` is an error.

```ts sketch
export function charge(boxes: uint32): uint32 {
    return checked(boxes * 75 + 25);
}
```

## Select the function

Save these settings as `tsonic.json`. A Tsonic `export` lets other
Tsonic files import `charge`. The `exports` setting also makes it
callable from C#. Use a path relative to the package root. Do not
set `main` in a library.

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

```sh
npx tsonic check
npx tsonic build
dotnet build -c Release
```

Open `out/csharp/manifest.json`. For a library `start` is null.
Find the `type` and `method` of `charge` in `exports`.
Use the generated type name in the manifest. The compiler uses
`Tsonic.Exports.Package_…` for generated exports. The separate
[package namespace](native-files.md#derive-the-package-namespace)
applies to native C# files you write.

The function can fail and completes synchronously, so `fails` is
`true` and `waits` is `false`. Next, [call it from C#](embedding.md).
