---
title: "Functions and captures"
description: "Call a helper on the device, pass a function through a generic wrapper and choose a layout for the inputs."
spec: ["GPU.md", "GENERICS.md", "OWNERSHIP.md"]
---

## Use a function on the host and the device

A kernel takes one `At` and returns `void`. The run supplies the position. In this example `steps` works on ordinary numbers. The host can call it to check a pixel. The device calls the same source for a whole image. Use an output buffer with one element per pixel.

```ts {file="plane.ts" result="compiles"}
import { type At, type Buffer, type Gpu } from "gpu:core";

function steps(x: float32, y: float32, limit: uint32): uint32 {
    let a: float32 = 0;
    let b: float32 = 0;
    for (let i: uint32 = 0; i < limit; i += 1) {
        const next = a * a - b * b + x;
        b = 2 * a * b + y;
        a = next;
        if (a * a + b * b > 4) { return i; }
    }
    return limit;
}

type Area = { left: float32, top: float32, scale: float32 };

function pixel(at: At, area: Area, out: Buffer<uint32>): void {
    const x = area.left + float32(at.global.x) * area.scale;
    const y = area.top + float32(at.global.y) * area.scale;
    at.set(out, steps(x, y, 100));
}

export function mandelbrot(
    gpu: Gpu,
    area: Area,
    width: uint32,
    height: uint32,
    out: Buffer<uint32>
): void {
    gpu.eachPlane(width, height, at => pixel(at, area, out));
}
```

At submission the kernel takes a copy of `area` and the handle `out`. Later changes to a host variable do not change that copy. The copied handle still refers to the same buffer. The compiler checks the functions reached through `pixel` as device code.

## Pass a function through a wrapper

The compiler must be able to select the function before device execution. Give it a named function or an arrow. A helper can forward it through several calls. The captured data travels to the device with the kernel. Choosing a function from runtime data gives `KERNEL03`.

```ts {file="map.ts" result="compiles"}
import { Copy, Plain } from "lang:capabilities";
import { type Buffer, type Gpu } from "gpu:core";

export function map<
    T extends Plain & Copy,
    R extends Plain
>(
    gpu: Gpu,
    from: Buffer<T>,
    to: Buffer<R>,
    change: (value: T) => R
): void {
    gpu.each(from.count, at =>
        at.set(to, change(at.read(from)[at.index])));
}

export function squares(
    gpu: Gpu,
    from: Buffer<float32>,
    to: Buffer<float32>
): void {
    map(gpu, from, to, x => x * x);
}
```

`Plain` permits an element in device storage. Here `map` also reads an element for use by value. A silent copy needs `T extends Plain & Copy`. The two bounds answer separate questions. See [device values](values.md).

When the compiler can prove a tile index is in range, for example from `at.thread.x % 8` for an eight-element row, it can omit the bounds check.

## Change the layout with a type constructor

The same type can describe one body with three scalar fields or three buffers containing the fields of many bodies. Here `Value` leaves its argument unchanged. `Buffer` puts the argument in device memory. The [type constructor](../generics/type-constructors.md) is fixed before the run.

```ts {file="bodies.ts" result="compiles"}
import { Plain } from "lang:capabilities";
import { typefn } from "lang:comptime";
import { type At, type Buffer, type Gpu } from "gpu:core";

type Value<T> = T;
type Body<F extends typefn<[Plain]>> = {
    x: F<float32>,
    y: F<float32>,
    mass: F<float32>
};

function load(at: At, all: Body<Buffer>, i: uint32): Body<Value> {
    return {
        x: at.read(all.x)[i],
        y: at.read(all.y)[i],
        mass: at.read(all.mass)[i]
    };
}

export function weights(
    gpu: Gpu,
    bodies: Body<Buffer>,
    out: Buffer<float32>
): void {
    gpu.each(out.count, at => {
        const body = load(at, bodies, at.index);
        at.set(out, body.mass * (body.x + body.y));
    });
}
```

## Keep input and output storage separate

A helper can select a buffer from a captured record, fixed array or union. For example, a kernel can read one field of `bodies` and write to `out` in the example above. Passing the same storage for both can make a read race a write. The compiler follows the buffer through helpers and their return values. When only the actual handles can establish whether the storage overlaps, the launch checks them.

An index known at compilation identifies one element of a fixed array. A runtime index can select any element, so keep the output separate from every possible input. A union selection identifies the selected arm. Mutually exclusive [feature choices](errors.md#check-a-feature) are checked separately.

If the compiler cannot trace a storage argument back to a capture, it reports `KERNEL02`. Pass the buffer into the kernel from the host. A native device helper that returns an unrelated handle cannot establish where its storage came from.

## Keep host operations outside

Kernels can use local variables, fixed arrays, records, value classes, unions, ordinary conditions, loops and early returns. A return must still respect [group barriers](groups.md). Interface bounds are available when the concrete operation can be selected statically.

Keep strings, regular expressions, growable collections, shared owners, locks, interface values and host resources on the CPU. Do file access and other `node:` or `js:` calls before or after the run. A kernel cannot suspend, yield, throw or catch. A forbidden capture gives `KERNEL01`. A forbidden operation in the kernel or a helper gives `KERNEL02`.
