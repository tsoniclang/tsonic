import { Plain } from "lang:capabilities";
import type { Buffer, Gpu } from "../core";
import { scan } from "./linear";

function scatter<T extends Plain>(
    gpu: Gpu,
    values: Buffer<T>,
    flags: Buffer<uint32>,
    positions: Buffer<uint32>,
    output: Buffer<T>,
): void {
    gpu.each(values.count, at => {
        const i = at.index;
        if (at.read(flags)[i] !== 0) {
            const position = at.read(positions)[i] - 1;
            at.cells(output).store(position, at.read(values)[i]);
        }
    });
}

async function selected<T extends Plain>(output: Buffer<T>, positions: Buffer<uint32>): Task<Buffer<T>> {
    if (positions.count === 0) {
        return output;
    }
    const count = await positions.part(positions.count - 1, 1).read();
    return output.part(0, count[0]);
}

export function filter<T extends Plain>(gpu: Gpu, values: Buffer<T>, keep: (value: T) => boolean): Task<Buffer<T>> {
    const flags = gpu.empty<uint32>(values.count);
    gpu.each(values.count, at => at.set<uint32>(flags, keep(at.read(values)[at.index]) ? 1 : 0));
    const positions = scan(gpu, flags);
    const output = gpu.empty<T>(values.count);
    scatter(gpu, values, flags, positions, output);
    return selected(output, positions);
}

// Each pair of runs is independent. Equal elements from the right run
// count all their equals on the left, preserving their order at each pass.
function merge<T extends Plain>(
    gpu: Gpu,
    from: Buffer<T>,
    to: Buffer<T>,
    width: uint32,
    less: (a: T, b: T) => boolean,
): void {
    gpu.each(from.count, at => {
        const values = at.read(from);
        const i = at.index;
        const value: borrow<T> = values[i];
        // The width is a power of two, even on the last partial run.
        const right = (i & width) !== 0;
        const offset = i & (width - 1);
        const begin = i - offset - (right ? width : 0);
        const rest = from.count - begin;
        const leftCount = rest < width ? rest : width;
        const after = rest - leftCount;
        const rightCount = after < width ? after : width;
        const other = right ? begin : begin + leftCount;
        let low: uint32 = 0;
        let high: uint32 = right ? leftCount : rightCount;
        while (low < high) {
            const mid = low + (high - low) / 2;
            const opposite: borrow<T> = values[other + mid];
            const before = right ? !less(value, opposite) : less(opposite, value);
            if (before) {
                low = mid + 1;
            } else {
                high = mid;
            }
        }
        at.cells(to).store(begin + offset + low, value);
    });
}

export function sort<T extends Plain>(gpu: Gpu, values: Buffer<T>, less: (a: T, b: T) => boolean): Buffer<T> {
    const count = values.count;
    let source = gpu.empty<T>(count);
    merge(gpu, values, source, 1, less);
    if (count <= 2) {
        return source;
    }
    let target = gpu.empty<T>(count);
    let width: uint32 = 2;
    while (width < count) {
        merge(gpu, source, target, width, less);
        if (width >= count - width) {
            return target;
        }
        const old = source;
        source = target;
        target = old;
        width *= 2;
    }
    return source;
}
