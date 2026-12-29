import type { Limits } from "./memory";
import { Grid, Triple, space } from "./shape";

function product(a: uint32, b: uint32): uint32 {
    if (a === 0 || b === 0) {
        throw new Error("GPU grid dimensions must be positive");
    }
    if (a > 4294967295 / b) {
        throw new Error("GPU index exceeds uint32");
    }
    return a * b;
}

function volume(dims: Triple): uint32 {
    return product(product(dims.x, dims.y), dims.z);
}

function exceeds(dims: Triple, maximum: Triple): boolean {
    return dims.x > maximum.x || dims.y > maximum.y || dims.z > maximum.z;
}

export function validate(grid: Grid, limits: Limits): void {
    const threads = volume(grid.threads);
    product(volume(grid.groups), threads);
    if (
        threads > limits.threadsPerGroup ||
        exceeds(grid.threads, limits.threads) ||
        exceeds(grid.groups, limits.groups)
    ) {
        throw new Error("GPU grid exceeds the limits of this device");
    }
}

// Every lane must reach the body, including a barrier in the last group.
function divisor(length: uint32, axis: uint32, remaining: uint32): uint32 {
    const capacity = axis < remaining ? axis : remaining;
    if (capacity === 0) {
        throw new Error("Invalid GPU thread limit");
    }
    let width = length < capacity ? length : capacity;
    while (length % width !== 0) {
        width -= 1;
    }
    return width;
}

export function automatic(width: uint32, height: uint32, depth: uint32, limits: Limits): Grid {
    const x = divisor(width, limits.threads.x, limits.threadsPerGroup);
    const y = divisor(height, limits.threads.y, limits.threadsPerGroup / x);
    const z = divisor(depth, limits.threads.z, limits.threadsPerGroup / x / y);
    return space(width / x, height / y, depth / z, x, y, z);
}
