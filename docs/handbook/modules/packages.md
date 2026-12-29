---
title: "Using an installed package"
description: "Choose a library by its import name. Find out which package supplies a module and when the compiler reads TypeScript declarations."
spec: ["lld/13-modules.md", "lld/14-descriptions.md", "lld/16-our-libraries.md"]
---

## Install one package

| 1. Platform | 2. Tsonic |
| --- | --- |
| Prepare the [platform project](../start/install.md) and install its native dependencies with its own tools. | Install the backend and Tsonic libraries through npm. Use `npx tsonic new` only for the starter files. |

| 1. Tsonic writes the files | 2. The platform builds them |
| --- | --- |
| `npx tsonic build` writes the selected output and stops. | [Run the platform command](../command-line/build.md) separately. Node runs JavaScript directly. |

For JavaScript, add the source library for Node in the folder containing your application's `package.json`.

```sh
npm install @tsonic/node-js
```

For Mojo, run `npm install @tsonic/node-native` in the [project folder](../mojo/build.md#setup).

For C#, install the package and reference its project.

```sh
npm install @tsonic/node-native
dotnet add reference node_modules/@tsonic/node-native/node-native.csproj
dotnet restore
```

For Rust, install the package and add its crate.

```sh
npm install @tsonic/node-native
cargo add --path node_modules/@tsonic/node-native
cargo fetch
```

The example uses `node:path`. Other modules can need additional
[Cargo features](../rust/libraries.md#enable-the-features-you-use).

Import one function in `src/main.ts`. The program checks that `basename` keeps just the file name.

```ts {file="main.ts" prints=""}
import { basename } from "node:path";

export function main(): void {
    const file = basename("orders/report.txt");
    if (file !== "report.txt") {
        throw new Error(file);
    }
}
```

```sh
npx tsonic build
```

For JavaScript run `node out/js/start.mjs`. For Mojo compile the output and run it.

```sh
pixi run mojo build -I out/mojo out/mojo/start.mojo -o app
./app
```

Use `dotnet run -c Release` on C# or `cargo run --release` on Rust.

This test finishes without output. To print the result, install the globals package and use the [console](../libraries/process.md).

## Match the import to the package

Use the package name for your target when you install a library. The name to import comes from the library's `tsonic.json`.

| Target | npm package for `node:path` | npm package for `js:console` |
| --- | --- | --- |
| [JavaScript](../javascript/libraries.md) | `@tsonic/node-js` | `@tsonic/globals-js` |
| [Mojo](../mojo/libraries.md) | `@tsonic/node-native` | `@tsonic/globals-native` |
| [C#](../csharp/libraries.md#install-dependencies) | `@tsonic/node-native` | `@tsonic/globals-native` |
| [Rust](../rust/libraries.md#install-dependencies) | `@tsonic/node-native` | `@tsonic/globals-native` |

For [typed JSON](../libraries/json.md), all four targets use
`@tsonic/json`. For example, install the globals and JSON packages
together on JavaScript.

```sh
npm install @tsonic/globals-js @tsonic/json
```

Choose the globals package from your target’s row. Follow the linked
instructions to add SDK or Cargo dependencies for both packages.

A name ending in `:` supplies the modules that start with it. A library with an ordinary name supplies that name and paths below it. Importing the name alone chooses its `index.ts`.

```ts {file="receipt.ts" call="receipt()" gives="35"}
import { parse } from "@tsonic/json";

type Order = { price: int32 };

export function receipt(): int32 {
    const order = parse<Order>('{"price":35}');
    return order.price;
}
```

## Find the owner of a name

The compiler first looks at the direct dependencies of the package containing the import. The installed package instance and the module within it identify a declaration. Two relative paths to that same module share it. Identical files in two separate installations have separate declarations.

Two installed Tsonic libraries claiming the same import give `LINK02`. The compiler will not guess which one you meant. Different packages in the program may depend on different versions.

If one library owns the import, the module must exist there and be public. Keep file endings off library imports. A [private module](writing-libraries.md) stays inaccessible even when you know where the file lives.

```ts {file="reader.ts" refused="LINK07"}
import { read } from "@tsonic/json/reader";

export function main(): void {}
```

```errors
import { read } from "@tsonic/json/reader";
                     ^ LINK07 "@tsonic/json/reader" No installed library and no library of the target has this name. Only the library @tsonic/json@0.3.0:node_modules/@tsonic/json itself can import @tsonic/json/reader.
```

Use the public `parse` function above. With the default settings, `lang:defaults` brings names such as `int32` into scope. The names `tsonic` and those starting with `tsonic/` or `tsonic:` are reserved.

For other names the backend reads the platform's libraries. See [npm packages](../javascript/libraries.md), [Mojo packages](../mojo/libraries.md), [.NET assemblies](../csharp/libraries.md) and [Rust crates](../rust/libraries.md).

## Make names available in every file

When you omit `autoImport` in [project settings](settings.md), the compiler uses `["lang:defaults"]`. A list you write replaces that list. An empty list supplies no names. To keep the defaults and use `console` in every file, install the globals package and list both modules.

```json
{
    "main": "src/main.ts",
    "targets": [
        "js",
        "mojo"
    ],
    "autoImport": ["lang:defaults", "js:console"]
}
```

Both targets use the same name `js:console`.

A local name wins. For example, inside a function with a parameter named `console`, that name means the parameter. Declarations and explicit imports in the file come next. The compiler then searches all modules in `autoImport` together. If two supply different declarations for a name you use, import the one you want explicitly. List order cannot break a tie. Two paths to the same declaration count once.

See [automatic imports and slash literals](package-settings.md) for a package that supplies both a helper and a literal grammar. The list affects only this package. Installing a library cannot add names to your other files without this setting.
