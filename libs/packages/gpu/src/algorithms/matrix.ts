import { Copy, Plain } from "lang:capabilities";
import { type Buffer, type Gpu, plane } from "../core";
import type { Numeric } from "./linear";

function area(width: uint32, height: uint32): uint32 {
    if (height !== 0 && width > 4294967295 / height) {
        throw new Error("GPU grid size exceeds uint32");
    }
    return width * height;
}

export class Grid2<T extends Plain> implements Copy {
    readonly values: Buffer<T>;
    readonly width: uint32;
    readonly height: uint32;

    constructor(values: Buffer<T>, width: uint32, height: uint32) {
        if (area(width, height) !== values.count) {
            throw new Error("GPU plane dimensions do not match the buffer");
        }
        this.values = values;
        this.width = width;
        this.height = height;
    }

    index(x: uint32, y: uint32): uint32 {
        if (x >= this.width || y >= this.height) {
            throw new Error("GPU plane index out of range");
        }
        return y * this.width + x;
    }
}

export class Grid3<T extends Plain> implements Copy {
    readonly values: Buffer<T>;
    readonly width: uint32;
    readonly height: uint32;
    readonly depth: uint32;

    constructor(values: Buffer<T>, width: uint32, height: uint32, depth: uint32) {
        if (area(area(width, height), depth) !== values.count) {
            throw new Error("GPU volume dimensions do not match the buffer");
        }
        this.values = values;
        this.width = width;
        this.height = height;
        this.depth = depth;
    }

    index(x: uint32, y: uint32, z: uint32): uint32 {
        if (x >= this.width || y >= this.height || z >= this.depth) {
            throw new Error("GPU volume index out of range");
        }
        return (z * this.height + y) * this.width + x;
    }
}

export function transpose<T extends Plain>(gpu: Gpu, input: Grid2<T>): Grid2<T> {
    const source = input.values;
    const width = input.width;
    const height = input.height;
    const out = gpu.empty<T>(source.count);
    gpu.eachPlane(width, height, at => {
        at.cells(out).store(at.global.x * height + at.global.y, at.read(source)[at.index]);
    });
    return new Grid2<T>(out, height, width);
}

function groups(n: uint32): uint32 {
    return n === 0 ? 0 : (n - 1) / 8 + 1;
}

export function multiply<T extends Numeric>(gpu: Gpu, left: Grid2<T>, right: Grid2<T>): Grid2<T> {
    const width = right.width;
    const height = left.height;
    const inner = left.width;
    if (right.height !== inner) {
        throw new Error("GPU product dimensions do not match");
    }
    const out = gpu.empty<T>(area(width, height));
    const result = new Grid2<T>(out, width, height);
    if (out.count === 0 || inner === 0) {
        return result;
    }
    const a = left.values;
    const b = right.values;
    const tiles = groups(inner);
    gpu.run(plane(groups(width), groups(height), 8, 8), at => {
        const l = at.shared<T, 64>();
        const r = at.shared<T, 64>();
        const x = at.global.x;
        const y = at.global.y;
        // Keep the tile bounds visible even when the launch shape is dynamic.
        const line = at.thread.y % 8;
        const column = at.thread.x % 8;
        const row = line * 8;
        const i = row + column;
        let total: T = 0;
        for (let tile: uint32 = 0; tile < tiles; tile += 1) {
            const u = tile * 8 + column;
            const v = tile * 8 + line;
            l.store(i, y < height && u < inner ? at.read(a)[y * inner + u] : 0);
            r.store(i, x < width && v < inner ? at.read(b)[v * width + x] : 0);
            at.barrier();
            for (let k: uint32 = 0; k < 8; k += 1) {
                total += l.load(row + k) * r.load(k * 8 + column);
            }
            at.barrier();
        }
        if (x < width && y < height) {
            at.cells(out).store(y * width + x, total);
        }
    });
    return result;
}
