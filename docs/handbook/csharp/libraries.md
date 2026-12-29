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
npm install @tsonic/globals-native @tsonic/node-native @tsonic/json
dotnet add reference \
  node_modules/@tsonic/globals-native/globals-native.csproj
dotnet add reference node_modules/@tsonic/node-native/node-native.csproj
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

```ts {file="main.ts" target="csharp" prints="today.json 360\n"}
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

On Linux the crypto operations that use OpenSSL need the host’s
`libcrypto.so.3`. On Apple silicon the globals package includes
`libcrypto.3.dylib`. The Node package supplies c-ares and nghttp2.
The SDK projects copy the appropriate native libraries to the output
for build and publish. Keep those files with the application when you
copy it to another machine.

### Workers in a single-file application

A framework-dependent single-file application has no separate entry
assembly. If you replace the worker environment, its executable must
still be able to find .NET. For a runtime installed in your home
directory, include its installation directory as `DOTNET_ROOT` in
`WorkerOptions.env`. A self-contained application includes its runtime.

### TLS and HTTPS

On Linux and macOS the C# provider uses .NET `SslStream`. These operations
report `ERR_TLS_UNSUPPORTED_OPTION`.

| Operation | Host limit |
| --- | --- |
| `alpnCallback` | The server cannot inspect the client's protocol list. Use `alpnProtocols` for a fixed list. |
| `getTicketKeys()` | The platform manages session ticket keys and their rotation. |
| `sigalgs` | The server cannot set a signature algorithm list per context. |
| `getCiphers()` | The stream reports the negotiated cipher suite and cannot list all enabled suites. |

Choose individual supported cipher suites. A mixed OpenSSL cipher
expression can fail with `ERR_SSL_NO_CIPHER_MATCH`. See the
[host differences](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/native/docs/differences.md)
for the full list of limits.

### TLS on macOS

The default .NET 11 TLS provider on macOS rejects a connection restricted
to TLS 1.3 with `ERR_TLS_INVALID_PROTOCOL_VERSION`. If your protocol
permits both TLS 1.2 and 1.3, offer that range and check the negotiated
version. If TLS 1.3 is required, handle the refusal. A negotiated cipher
outside an explicit selection fails with `ERR_SSL_NO_CIPHER_MATCH`.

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
