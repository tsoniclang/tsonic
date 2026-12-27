# @tsonic/memory

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/memory`

[Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use) supports `@tsonic/memory` on JavaScript, Mojo, C# and Rust.

After installing the npm package, complete the native setup for your target.

- [C#](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/libraries.md) requires `dotnet add reference node_modules/@tsonic/memory/memory.csproj` and `dotnet restore`.
- [Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md) requires `cargo add --path node_modules/@tsonic/memory` and `cargo fetch`.

```ts
import { unfilled, unfilledArray } from "@tsonic/memory";

export function example(): int32 {
    let page = unsafe(() => unfilled<uint8>(4096));
    for (let i: uint32 = 0; i < page.count; i += 1) page[i] = uint8(i % 256);
    let pair = unsafe(() => unfilledArray<int32, 2>());
    pair[0] = int32(page[20]);
    pair[1] = int32(page[22]);
    return pair[0] + pair[1];
}
```

Each element must be `Plain`. It may contain numbers, fixed arrays or
plain records. The list has the requested count immediately. On every
target, fill every element in full before reading, copying, lending or
relocating the storage. JavaScript may initialize the storage. Never rely
on the initial contents. If filling fails the container can be dropped.

When elements own resources, use an ordinary list and call `reserve` and `add`.
[Design and checks](https://github.com/tsoniclang/libs/blob/main/memory/docs/design.md)
