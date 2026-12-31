---
title: "Libraries and native files"
description: "Use js: and node: modules, restore SDK projects and read .NET assemblies."
spec: ["BOUNDARIES.md", "LANGUAGE.md"]
---

## Install dependencies

Start with the [application project](build.md). The Tsonic libraries are
source packages. npm installs them, and the compiler writes C# for the
parts your program uses. The SDK project needs no reference to them.

```sh
npm install @tsonic/globals-native @tsonic/node-native @tsonic/json
```

A package from npm can also contain its own `.csproj`, for example for a
dependency from NuGet. Add a reference to that project. If it is missing,
the compiler reports `CSHARP_PROJECT` with the command to run.

Keep the npm source exclusion in the application project. Keep .NET
dependencies in the SDK project and use NuGet to restore them.

## Use globals and Node modules

The `js:` and `node:` names stay the same in Tsonic source. Each
installed package supplies the implementations for this target.
Put this program in `src/main.ts`.

```ts {file="main.ts" target="csharp" prints="today.json 360\n"}
import { console } from "js:console";
import { basename, join } from "node:path";
import { parse } from "@tsonic/json";

type Order = { price: int32, quantity: int32 };

export function main(): void {
    const order = parse<Order>('{"price":120,"quantity":3}');
    const file = join("orders", "today.json");
    const total = order.price * order.quantity;
    console.log(`${basename(file)} ${total}`);
}
```

```sh
npx tsonic check
npx tsonic build
```

Run the `dotnet build` line that Tsonic printed, then start the program.

```sh
dotnet run -c Release --no-build
```

The application prints `today.json 360`. See [Node modules](../libraries/modules.md)
for the shared API and [typed JSON](../libraries/json.md) for more on
records and validation.

### Workers in a single-file application

A framework-dependent single-file application has no separate entry
assembly. If you replace the worker environment, its executable must
still be able to find .NET. For a runtime installed in your home
directory, include its installation directory as `DOTNET_ROOT` in
`WorkerOptions.env`. A self-contained application includes its runtime.

## Import a .NET type

For a public type such as `Directory` in `System.IO`, import the
type from its namespace. The reader uses the .NET 11 reference pack
and the restored project’s references.

```ts sketch
import { Directory } from "System.IO";

export function main(): void {
    if (!Directory.Exists(".")) {
        throw new Error("Missing working directory");
    }
}
```

### Values that a .NET method takes

The metadata of .NET does not say whether a method keeps a value or only
looks at it. For a parameter whose type is a type parameter, such as
`item` in `HashSet<T>.Contains(T item)`, the method therefore takes the
value over. Numbers, texts, records of them and classes with `Copy` are
copied and stay usable. A value of another class is gone after the call.

```ts sketch
import { HashSet } from "System.Collections.Generic";

class User {
    name: string;
    constructor(name: string) { this.name = name; }
}

export function known(names: HashSet<string>, name: string): boolean {
    return names.Contains(name) && name.length > 0;
}

export function has(users: HashSet<User>, user: owned<User>): boolean {
    // `user` is handed over here and cannot be used afterwards.
    return users.Contains(move(user));
}
```

Use a key such as the name of the user, or write the operation in a
[native file](native-files.md) whose input is only read. Parameters with
`in` or `ref` are lent and stay usable.

For your own assembly keep its metadata and references current.
If the reader cannot describe a member, expose a smaller operation in
a native file. An SDK build also checks the local implementation.

## Write an implementation

For code written entirely in Tsonic, use `render.csharp.ts` to select
a [target-specific source](../modules/targets.md). For a native
function, see [Write native files](native-files.md) for a complete
program and a local npm package.
