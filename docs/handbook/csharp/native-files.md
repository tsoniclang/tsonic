---
title: "Write native files"
description: "Use a local C# function, then ship a native operation in an npm package and test it from an application."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/14-descriptions.md"]
---

## Give a program a native function

In the [application project](build.md), put this declaration in `src/render.ts`.

```ts sketch
export declare function half(n: int32): int32;
```

Put its implementation in `src/render.cs`.
Use a public static method on a public static class in the global
namespace. For a file in a subfolder, join the path components below
`src` with underscores, as in `text_render` for `src/text/render.cs`.

```csharp
public static class render
{
    public static int half(int n) => n / 2;
}
```

In `src/render.rules.json`, say which threads may call the operation
and what it requires, retains and returns. This operation keeps
nothing, has no precondition and cannot fail.

```json
{
    "half": {
        "thread": "any",
        "requires": "nothing",
        "fails": false,
        "inputs": [{ "keeps": false, "escapes": "no" }]
    }
}
```

Replace `src/main.ts` with this caller.

```ts sketch
import { half } from "./render";

export function main(): void {
    if (half(42) !== 21) {
        throw new Error("Bad half");
    }
}
```

```sh
npx tsonic check
npx tsonic build
dotnet build -c Release
dotnet run -c Release --no-build
```

The application exits silently. The [rules](../modules/external.md)
describe the contract with the caller. Keep the declaration, the
implementation and the rules together when you change it.

A program uses the global namespace. A package supplies a namespace of
its own. The SDK can warn with `CS8981` about the lowercase class names
`render` and `index` in these examples. The class name follows the file
path. Rename both together when choosing a different name.

## Pass a nested value

For a record with two to seven fields, use a C# tuple in declaration
order. Apply the same rule inside the tuple. For example, suppose a
`Point` has two `int32` fields, `x` and `y`, and a `Pair` has two
`Point` fields, `a` and `b`. Both declarations describe values with
`"category": "value"` in the rules file.

The C# type of the pair is `((int x, int y) a, (int x, int y) b)`.
Returning `((1, 2), (3, 4))` gives the caller `pair.a.y` equal to `2`
and `pair.b.x` equal to `3`. You can name the tuple elements in C#.
Their order determines where each value goes.

The same tuple shape works for a read input, an owned input and a
result. The Tsonic declaration still determines who owns the input.
A mutable receiver needs writable named fields.

## Supply a native function in an npm package

A shop packs twelve items in each box. The package returns the number
of completely filled boxes. Create a folder called `box-count` alongside
the application and work in that folder.

Use this `package.json`. Include the Tsonic source, rules and the files
the platform needs after installation.

```json
{
    "name": "@parcel/box-count",
    "version": "1.0.0",
    "files": ["src", "tsonic.json", "BoxCount.csproj"]
}
```

Create `tsonic.json` with the same package name.

```json
{
    "name": "@parcel/box-count",
    "targets": ["csharp"]
}
```

The package entry is `src/index.ts`.

```ts sketch
export declare function count(items: uint32): uint32;
```

In `src/index.rules.json`, describe the operation. The divisor is always
twelve. A nonnegative input in range always produces a result in range.

```json
{
    "count": {
        "thread": "any",
        "requires": "nothing",
        "fails": false,
        "inputs": [{ "escapes": "no", "keeps": false }]
    }
}
```

### Derive the package namespace

Put the implementation in `src/index.cs`. Each native file of this
package uses the same file-scoped namespace.

```csharp
namespace parcel.box_count;

public static class index
{
    public static uint count(uint items) => items / 12;
}
```

The npm name determines the namespace. Remove the initial `@`, split
on `/` and join the parts with dots. In each part replace characters
that cannot occur in a C# name with `_`. Prefix a leading digit with
`_` and escape a C# keyword with `@`. Thus `@parcel/box-count` becomes
`parcel.box_count`. The file path gives the static class name, just as
it does in a program.

These rules apply when building a package at its own root and when
using it as a dependency. Two packages can both supply an `index` class
in different namespaces. Names like `box-count` and `box_count` in the
same npm scope collide. A missing or wrong namespace or a collision
gives `CSHARP_LINK`. Keep a type private to the package that defines it.
Copying its source into another namespace creates a different CLR type.

Create `BoxCount.csproj`. Only the native sources belong in this
provider project.

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="src/**/*.cs" />
  </ItemGroup>
</Project>
```

## Pack and test the installed files

From `box-count`, build the native project and make a local npm archive.

```sh
dotnet build -c Release
npm pack
```

Back at the application root, install that archive. Use the
installed copy for the platform dependency too.

```sh
npm install ../box-count/parcel-box-count-1.0.0.tgz
dotnet add reference node_modules/@parcel/box-count/BoxCount.csproj
dotnet restore
```

Replace `src/main.ts` in the application with this program.

```ts sketch
import { count } from "@parcel/box-count";

export function main(): void {
    if (count(38) !== 3 || count(11) !== 0) {
        throw new Error("Box count");
    }
}
```

```sh
npx tsonic check
npx tsonic build
dotnet run -c Release
```

The application exits without printing anything. After changing the package, rebuild it,
pack and install the new version and run the application again.
