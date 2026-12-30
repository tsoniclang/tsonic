# @tsonic/gpu

Use Node 26.13.1 or later in the 26 series on Linux x64 with glibc 2.38 or later, or macOS 13.5 or later on Apple silicon. Keep optional dependencies enabled so npm can select the native compiler. [Set up the project](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/start/install.md).

`npm install @tsonic/gpu`

`gpu:core` supplies queues, buffers, grids and the operations of a thread.
For vectors run `npm install @tsonic/simd`. Import `Vector` and `Mask` from that package.
`gpu:math` supplies scalar operations. `gpu:algorithms` supplies
map, zip, reduce, sum, min, max, scan, filter, sort, transpose and multiply.

In [Tsonic 0.3.0](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/reference/targets.md#which-features-can-i-use) GPU execution requires Mojo and
compatible Linux hardware. JavaScript checks kernels and reports no
devices. C# and Rust reject imports from this package.

## Mojo

Install the compiler and library with npm. On Linux x64 use a Pixi
environment with Mojo 1.3.0 and MAX 26.8.0.

```sh
npm install --save-dev tsonic @tsonic/mojo
npm install @tsonic/gpu
npx tsonic new mojo
```

Create `pixi.toml` in the project folder.

```toml
[workspace]
name = "scale"
channels = ["https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }]

[dependencies]
mojo = "==1.3.0"
max-core = "==26.8.0"
```

Run `pixi install` and replace `src/main.ts` with the following program.

```ts
import { Gpu } from "gpu:core";

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("This computer has no usable GPU");
    }
    const values = gpu.buffer<float32>([1, 2, 3, 4]);
    const factor: float32 = 3;
    gpu.each(values.len(), at => {
        const cells = at.cells(values);
        cells.store(at.index, cells.load(at.index) * factor);
    });
    const result = await values.read();
    if (result[0] !== 3 || result[1] !== 6 || result[2] !== 9 || result[3] !== 12) {
        throw new Error("GPU scale");
    }
}
```

Run `npx tsonic build`, then
`pixi run mojo build -I out/mojo out/mojo/start.mojo -o app` and `./app`. The program exits silently when the
four values match. The call to `each` queues one operation per element.
Awaiting `read` waits for that work and returns the result on the host.

## JavaScript

Install the package with `npm install @tsonic/gpu`
in a Tsonic JavaScript project. The JavaScript compiler checks kernels.
The JavaScript runtime provides CPU math and vectors. Device discovery
returns `null` from `Gpu.first()` and an empty list from `Gpu.all()`.
Use a CPU implementation in that branch to run without a GPU.

[Run a first kernel](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/gpu/first.md).
