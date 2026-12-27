# @tsonic/simd

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

The JavaScript implementation evaluates one lane at a time. Use
`Vector` to share source across targets. For speed on JavaScript, use
a plain loop. The tests report vector timings without a JavaScript speed limit.

[Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use) supports `@tsonic/simd` on JavaScript, Mojo, C# and Rust.

```sh
npm install @tsonic/simd
```

After installing the npm package, complete the native setup for your target.

- [C#](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/csharp/libraries.md) requires `dotnet add reference node_modules/@tsonic/simd/simd.csproj` and `dotnet restore`.
- [Rust](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/rust/libraries.md) requires `cargo add --path node_modules/@tsonic/simd` and `cargo fetch`.

The element type and lane count are part of the type. A load takes a
snapshot. The offset counts elements relative to the input slice.

```ts
import { Vector } from "@tsonic/simd";

export function total(values: Slice<float32>): float32 {
    const weights = new Vector<float32, 4>([1, 2, 3, 4]);
    return Vector.load<float32, 4>(values, 0).dot(weights);
}
```

Use `load` and `store` to check all lanes before touching the slice.
An author using `unsafe(() => Vector.loadAt<float32, 4>(values, i))` or
`unsafe(() => weights.storeAt(output, i))` must establish that at least
four lanes remain starting at `i`. This requirement also holds with `--test`.

Arithmetic works lane by lane. `a.multiplyAdd(b, c)` computes `a * b + c`
and may fuse the floating operations depending on the target. `a.less(b)` and `a.equal(b)`
return masks. `a.choose(mask, b)` keeps the lanes of `a` with a true mask.
`sum` and `dot` accumulate in increasing lane order. `min` and `max` need
a nonempty vector. `cast<T>` applies the ordinary conversion to every lane.

The GPU package re-exports these same types in `gpu:core`. A program using
only this package needs no GPU or MAX.

[Vectors on the CPU](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/collections/simd.md).
