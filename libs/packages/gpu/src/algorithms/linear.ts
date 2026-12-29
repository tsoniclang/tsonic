import { bfloat16 } from "lang:numbers";
import { Plain } from "lang:capabilities";
import { type Buffer, type Gpu, line } from "../core";
import { tileSize } from "common:gpu/memory";
import { min as smaller, max as larger } from "../math";

export type Numeric =
    int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

export function map<T extends Plain, R extends Plain>(
    gpu: Gpu,
    from: Buffer<T>,
    to: Buffer<R>,
    change: (value: T) => R,
): void {
    if (from.count !== to.count) {
        throw new Error("GPU map lengths differ");
    }
    gpu.each(from.count, at => at.set(to, change(at.read(from)[at.index])));
}

export function zip<A extends Plain, B extends Plain, R extends Plain>(
    gpu: Gpu,
    left: Buffer<A>,
    right: Buffer<B>,
    to: Buffer<R>,
    join: (left: A, right: B) => R,
): void {
    if (left.count !== right.count || left.count !== to.count) {
        throw new Error("GPU zip lengths differ");
    }
    gpu.each(to.count, at => at.set(to, join(at.read(left)[at.index], at.read(right)[at.index])));
}

function pair<T extends Plain>(gpu: Gpu, from: Buffer<T>, to: Buffer<T>, join: (left: T, right: T) => T): void {
    gpu.each(to.count, at => {
        const items = at.read(from);
        const left = at.index * 2;
        if (left + 1 < from.count) {
            at.set(to, join(items[left], items[left + 1]));
        } else {
            at.set(to, items[left]);
        }
    });
}

function tile<T extends Plain>(
    gpu: Gpu,
    from: Buffer<T>,
    to: Buffer<T>,
    lanes: uint32,
    join: (left: T, right: T) => T,
): void {
    const room = gpu.room<T>(lanes);
    gpu.run(line(to.count, lanes), at => {
        const values = at.read(from);
        const cells = at.shared<T>(room);
        const i = at.thread.x;
        const left = at.index * 2;
        if (left + 1 < from.count) {
            cells.store(i, join(values[left], values[left + 1]));
        } else if (left < from.count) {
            cells.store(i, values[left]);
        }

        // Each run starts at its first lane. Only that lane writes on this level.
        const remaining = from.count - at.group.x * at.grid.threads.x * 2;
        for (let span: uint32 = 1; span < at.grid.threads.x; span *= 2) {
            at.barrier();
            if ((i & (span * 2 - 1)) === 0 && (i + span) * 2 < remaining) {
                cells.store(i, join(cells.load(i), cells.load(i + span)));
            }
        }
        if (i === 0) {
            at.cells(to).store(at.group.x, cells.load(0));
        }
    });
}

async function result<T extends Plain>(values: Buffer<T>): Task<T> {
    if (values.count === 0) {
        throw new Error("Cannot reduce an empty GPU buffer without an identity");
    }
    let single = await values.read();
    return single.remove(0);
}

function fold<T extends Plain>(gpu: Gpu, values: Buffer<T>, join: (left: T, right: T) => T): Task<T> {
    if (values.count === 0) {
        return result(values);
    }
    const lanes = tileSize<T>(gpu.limits, values.native);
    const width = 2 * lanes;
    const first = (values.count - 1) / width + 1;
    const second = first === 1 ? uint32(0) : (first - 1) / width + 1;
    const space = gpu.empty<T>(first + second);
    let from = values;
    let start: uint32 = 0;
    while (from.count > 0) {
        const count = (from.count - 1) / width + 1;
        const to = space.part(start, count);
        if (lanes === 1 || from.count <= 2) {
            pair(gpu, from, to, join);
        } else {
            tile(gpu, from, to, lanes, join);
        }
        from = to;
        if (count === 1) {
            break;
        }
        start = start === 0 ? first : 0;
    }
    return result(from);
}

async function immediate<T extends Plain>(value: owned<T>): Task<T> {
    return move(value);
}

export function reduce<T extends Plain>(
    gpu: Gpu,
    values: Buffer<T>,
    identity: owned<T>,
    join: (left: T, right: T) => T,
): Task<T> {
    if (values.count === 0) {
        return immediate<T>(move(identity));
    }
    return fold(gpu, values, join);
}

export function sum<T extends Numeric>(gpu: Gpu, values: Buffer<T>): Task<T> {
    if (values.count === 0) {
        return immediate<T>(0);
    }
    return fold<T>(gpu, values, (a, b) => a + b);
}

export function min<T extends Numeric>(gpu: Gpu, values: Buffer<T>): Task<T> {
    return fold<T>(gpu, values, (a, b) => smaller<T>(a, b));
}

export function max<T extends Numeric>(gpu: Gpu, values: Buffer<T>): Task<T> {
    return fold<T>(gpu, values, (a, b) => larger<T>(a, b));
}

function totals<T extends Numeric>(gpu: Gpu, from: Buffer<T>, to: Buffer<T>, span: uint32): void {
    gpu.each(from.count, at => {
        const values = at.read(from);
        const i = at.index;
        at.set(to, i < span ? values[i] : values[i - span] + values[i]);
    });
}

export function scan<T extends Numeric>(gpu: Gpu, values: Buffer<T>): Buffer<T> {
    const count = values.count;
    const first = gpu.empty<T>(count);
    totals(gpu, values, first, 1);
    if (count <= 2) {
        return first;
    }
    let source = first;
    let target = gpu.empty<T>(count);
    let span: uint32 = 2;
    while (span < count) {
        totals(gpu, source, target, span);
        if (span >= count - span) {
            return target;
        }
        const previous = source;
        source = target;
        target = previous;
        span *= 2;
    }
    return source;
}
