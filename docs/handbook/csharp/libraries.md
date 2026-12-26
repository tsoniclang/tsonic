---
title: "Libraries and native files"
description: "Use js: and node: modules, restore SDK projects and read .NET assemblies."
spec: ["BOUNDARIES.md", "lld/13-modules.md", "lld/14-descriptions.md"]
---

## Install dependencies

Start with the [application project](build.md). npm supplies the Tsonic
declarations and source. For a package with native C# files, add its
project to the SDK references as well.
A package written entirely in Tsonic needs only the npm step.

To use `js:globals`, `node:path` and `@tsonic/json`, run these commands
at the application root.

```sh
npm install @tsonic/globals-csharp @tsonic/node-csharp @tsonic/json
dotnet add reference \
  node_modules/@tsonic/globals-csharp/globals-csharp.csproj
dotnet add reference node_modules/@tsonic/node-csharp/node-csharp.csproj
dotnet add reference node_modules/@tsonic/json/json.csproj
dotnet restore
```

Keep the npm source exclusion in the application project. Build each
provider through its project reference. Keep .NET dependencies in the
SDK project and use NuGet to restore them.

## Use globals and Node modules

The `js:` and `node:` names stay the same in Tsonic source. Each
installed package supplies the implementations for this target.
Put this program in `src/main.ts`.

```ts sketch
import { console } from "js:globals";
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
dotnet run -c Release
```

The application prints `today.json 360`. See [Node modules](../libraries/modules.md)
for the shared API and [typed JSON](../libraries/json.md) for more on
records and validation.

The C# package does not yet offer `node:worker_threads`. Use the
[asynchronous task API](../concurrency/tasks.md) for work on the
calling thread. Code that requires a separate worker needs its own
implementation.

On Linux the crypto operations that use OpenSSL need the host’s
`libcrypto.so.3`. On Apple silicon the globals package includes
`libcrypto.3.dylib`. The Node package supplies c-ares and nghttp2.
The SDK projects copy the appropriate native libraries to the output
for build and publish. Keep those files with the application when you
copy it to another machine.

## Prepare the assembly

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

For your own assembly keep its metadata and references current.
If the reader cannot describe a member, expose a smaller operation in
a native file. An SDK build also checks the local implementation.

## Write an implementation

For code written entirely in Tsonic, use `render.csharp.ts` to select
a [target-specific source](../modules/targets.md). For a native
function, see [Write native files](native-files.md) for a complete
program and a local npm package.
