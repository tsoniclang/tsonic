import { Plain } from "lang:capabilities";
import { console } from "js:console";
import { performance } from "js:performance";
import { Gpu, type Buffer } from "gpu:core";
import { exp } from "gpu:math";
import { Grid2, map, zip, transpose, multiply, reduce, sum, min, max, scan, filter, sort } from "gpu:algorithms";

function time(name: string, start: float64, repetitions: uint32): void {
    const us = ((performance.now() - start) * 1000) / float64(repetitions);
    console.log(`${name} ${us}`);
}

async function point<T extends Plain>(values: Buffer<T>, index: uint32): Task<T> {
    let single = await values.part(index, 1).read();
    return single.remove(0);
}

async function matrices(gpu: Gpu, n: uint32): Task<void> {
    const count = n * n;
    const left = gpu.empty<float32>(count);
    const right = gpu.empty<float32>(count);
    const to = gpu.empty<float32>(count);
    gpu.each(count, at => at.set(left, 0.5));
    gpu.each(count, at => at.set(right, 0.25));
    const a = new Grid2<float32>(left, n, n);
    const b = new Grid2<float32>(right, n, n);
    await gpu.done();
    const start = performance.now();
    for (let i = 0; i < 400; i += 1) {
        map(gpu, left, to, x => x * 2);
    }
    await gpu.done();
    time("map", start, 400);
    if ((await point(to, 0)) !== 1) {
        throw new Error("map");
    }

    const pairs = performance.now();
    for (let i = 0; i < 400; i += 1) {
        zip(gpu, left, right, to, (x, y) => (x / (1 + exp(-x))) * y);
    }
    await gpu.done();
    time("zip", pairs, 400);
    const value = await point(to, 0);
    if (!(value > 0.0778 && value < 0.07782)) {
        throw new Error("zip");
    }

    let result = a;
    const flip = performance.now();
    for (let i = 0; i < 100; i += 1) {
        result = transpose(gpu, a);
    }
    await gpu.done();
    time("transpose", flip, 100);
    if ((await point(result.values, count - 1)) !== 0.5) {
        throw new Error("transpose");
    }

    const product = performance.now();
    for (let i = 0; i < 8; i += 1) {
        result = multiply(gpu, a, b);
    }
    await gpu.done();
    time("multiply", product, 8);
    if ((await point(result.values, count - 1)) !== 128) {
        throw new Error("multiply");
    }
}

async function folds(gpu: Gpu, input: Buffer<uint32>): Task<void> {
    let value: uint32 = 0;
    const reduction = performance.now();
    for (let i = 0; i < 40; i += 1) {
        value = await reduce(gpu, input, 0, (a, b) => a + b);
    }
    time("reduce", reduction, 40);
    if (value !== 536346624) {
        throw new Error("reduce");
    }

    const adding = performance.now();
    for (let i = 0; i < 40; i += 1) {
        value = await sum(gpu, input);
    }
    time("sum", adding, 40);
    if (value !== 536346624) {
        throw new Error("sum");
    }

    const small = performance.now();
    for (let i = 0; i < 40; i += 1) {
        value = await min(gpu, input);
    }
    time("min", small, 40);
    if (value !== 0) {
        throw new Error("min");
    }

    const large = performance.now();
    for (let i = 0; i < 40; i += 1) {
        value = await max(gpu, input);
    }
    time("max", large, 40);
    if (value !== 1023) {
        throw new Error("max");
    }
}

async function ordered(gpu: Gpu, input: Buffer<uint32>): Task<void> {
    let result = input;
    const totals = performance.now();
    for (let i = 0; i < 12; i += 1) {
        result = scan(gpu, input);
    }
    await gpu.done();
    time("scan", totals, 12);
    if ((await point(result, input.count - 1)) !== 536346624) {
        throw new Error("scan");
    }

    const selection = performance.now();
    for (let i = 0; i < 12; i += 1) {
        result = await filter(gpu, input, x => x % 2 === 0);
    }
    time("filter", selection, 12);
    if (result.count !== input.count / 2 || (await point(result, 0)) !== 1022) {
        throw new Error("filter");
    }

    const order = performance.now();
    for (let i = 0; i < 2; i += 1) {
        result = sort(gpu, input, (a, b) => a < b);
    }
    await gpu.done();
    time("sort", order, 2);
    if ((await point(result, 0)) !== 0 || (await point(result, input.count - 1)) !== 1023) {
        throw new Error("sort");
    }
}

export async function main(): Task<void> {
    const gpu = await Gpu.first();
    if (gpu === null) {
        throw new Error("No device");
    }
    const n: uint32 = 1024;
    const input = gpu.empty<uint32>(n * n);
    gpu.each(input.count, at => at.set(input, 1023 - (at.index % 1024)));
    await gpu.done();
    for (let i = 0; i < 16; i += 1) {
        await matrices(gpu, n);
        await folds(gpu, input);
        await ordered(gpu, input);
    }
}
