import { concat, decimal } from "./tree.js";
import { type ImplicitlyCopyable, move, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { aligned, bytes } from "./layout.js";

export class View implements ImplicitlyCopyable {
    readonly device: uint32;
    readonly allocation: uint32;
    readonly start: uint32;
    readonly end: uint32;
    readonly readOnly: boolean;
    constructor(device: uint32, allocation: uint32, start: uint32, end: uint32, readOnly: boolean) {
        this.device = device;
        this.allocation = allocation;
        this.start = start;
        this.end = end;
        this.readOnly = readOnly;
    }
}

export function endOffset(first: uint32, count: uint32, stride: uint32, capacity: uint32): uint32 | null {
    if (first > 0xffff_ffff - count) return null;
    const end = bytes(stride, first + count);
    if (end === null || end > capacity) return null;
    return end;
}

// Input contains only views whose access guards are enabled.
export function compatible(device: uint32, views: List<View>): boolean {
    for (let i: uint32 = 0; i < rowCount(views); i += 1) {
        const a = rowAt(views, i);
        if (a.device !== device || a.start > a.end) return false;
        if (a.start === a.end) continue;
        for (let j: uint32 = 0; j < i; j += 1) {
            const b = rowAt(views, j);
            if (a.allocation !== b.allocation || a.readOnly === b.readOnly || b.start === b.end) continue;
            if (a.start < b.end && b.start < a.end) return false;
        }
    }
    return true;
}

export class Binding implements ImplicitlyCopyable {
    readonly group: uint32;
    readonly slot: uint32;
    readonly name: string;
    readonly minimum: uint32;
    readonly writable: boolean;
    constructor(group: uint32, slot: uint32, name: string, minimum: uint32, writable: boolean) {
        this.group = group;
        this.slot = slot;
        this.name = name;
        this.minimum = minimum;
        this.writable = writable;
    }

    declaration(): string {
        const mode = this.writable ? "read_write" : "read";
        const element = this.writable ? "atomic<u32>" : "u32";
        return concat(concat(concat(concat(concat(concat(concat(concat(concat(concat("@group(", decimal(this.group)), ") @binding("), decimal(this.slot)), ") var<storage, "), mode), "> "), this.name), ": array<"), element), ">;");
    }

    // Addresses are checked byte offsets. Packed lanes never cross a word.
    accessors(): string {
        const name = this.name;
        const load = this.writable ? concat(concat("atomicLoad(&", name), "[i])") : concat(name, "[i]");
        const read = concat(concat(concat(concat("fn read_", name), "(p:u32, mask:u32) -> u32 {\n  let i = p >> 2u;\n  return ("), load), " >> ((p & 3u) * 8u)) & mask;\n}");
        if (!this.writable) return read;
        const update = concat("exchange_", name);
        let body = concat(read, concat("\nfn ", update));
        body = concat(body, "(p:u32, mask:u32, value:u32, compare:bool, expected:u32) -> u32 {\n");
        body = concat(body, "  let i = p >> 2u; let shift = (p & 3u) * 8u;\n");
        body = concat(body, concat("  var old = atomicLoad(&", concat(name, "[i]);\n")));
        body = concat(body, "  loop {\n    let lane = (old >> shift) & mask;\n");
        body = concat(body, "    if (compare && lane != (expected & mask)) { return lane; }\n");
        body = concat(body, "    let next = (old & ~(mask << shift)) | ((value & mask) << shift);\n");
        body = concat(body, concat("    let result = atomicCompareExchangeWeak(&", concat(name, "[i], old, next);\n")));
        body = concat(body, "    if (result.exchanged) { break; }\n    old = result.old_value;\n  }\n  return (old >> shift) & mask;\n}");
        body = concat(body, concat("\nfn write_", concat(name, "(p:u32, mask:u32, value:u32) {\n")));
        return concat(body, concat("  _ = ", concat(update, "(p, mask, value, false, 0u);\n}")));
    }
}

// Each selected view points into one binding, even when disjoint lanes share a word.
export class Region implements ImplicitlyCopyable {
    readonly allocation: uint32;
    readonly offset: uint32;
    readonly length: uint32;
    readonly writable: boolean;
    constructor(allocation: uint32, offset: uint32, length: uint32, writable: boolean) {
        this.allocation = allocation;
        this.offset = offset;
        this.length = length;
        this.writable = writable;
    }
}

export function regions(device: uint32, views: List<View>, alignment: uint32, maximum: uint32): List<Region> | null {
    if (alignment === 0 || alignment % 4 !== 0 || !compatible(device, views)) return null;
    let result = createList<Region>();
    for (let i: uint32 = 0; i < rowCount(views); i += 1) {
        const first = rowAt(views, i);
        let seen = false;
        let low: uint32 = 0xffff_ffff;
        let high: uint32 = 0;
        let writable = false;
        for (let j: uint32 = 0; j < rowCount(views); j += 1) {
            const item = rowAt(views, j);
            if (item.allocation !== first.allocation) continue;
            if (j < i) { seen = true; break; }
            if (!item.readOnly) writable = true;
            if (item.start === item.end) continue;
            if (item.start < low) low = item.start;
            if (item.end > high) high = item.end;
        }
        if (seen) continue;
        const offset: uint32 = high === 0 ? 0 : low - low % alignment;
        const end = aligned(high === 0 ? 4 : high, 4);
        if (end === null || end - offset > maximum) return null;
        appendRow(result, new Region(first.allocation, offset, end - offset, writable));
    }
    return move(result);
}

export class Shape implements ImplicitlyCopyable {
    readonly x: uint32;
    readonly y: uint32;
    readonly z: uint32;
    constructor(x: uint32, y: uint32, z: uint32) { this.x = x; this.y = y; this.z = z; }
    volume(): uint32 | null {
        if (this.x === 0 || this.y === 0 || this.z === 0) return 0;
        const plane = bytes(this.x, this.y);
        return plane === null ? null : bytes(plane, this.z);
    }
    fits(maximum: Shape): boolean {
        return this.x <= maximum.x && this.y <= maximum.y && this.z <= maximum.z;
    }
}

export class Dispatch implements ImplicitlyCopyable {
    readonly groups: Shape;
    readonly threads: Shape;
    constructor(groups: Shape, threads: Shape) { this.groups = groups; this.threads = threads; }
    valid(groupLimit: Shape, threadLimit: Shape, maximum: uint32): boolean {
        const total = this.groups.volume();
        const lanes = this.threads.volume();
        return this.groups.fits(groupLimit) && this.threads.fits(threadLimit) && total !== null
            && lanes !== null && lanes !== 0 && lanes <= maximum && bytes(total, lanes) !== null;
    }
}

// Use exact tiles for implicit grids. Explicit group launches supply Dispatch directly.
function divisor(extent: uint32, preferred: uint32): uint32 {
    let left = extent;
    let right = preferred;
    while (right !== 0) {
        const next = left % right;
        left = right;
        right = next;
    }
    return left;
}

export function grid(size: Shape, preferred: Shape): Dispatch | null {
    if (preferred.x === 0 || preferred.y === 0 || preferred.z === 0 || size.volume() === null) return null;
    const x = divisor(size.x, preferred.x);
    const y = divisor(size.y, preferred.y);
    const z = divisor(size.z, preferred.z);
    return new Dispatch(new Shape(size.x / x, size.y / y, size.z / z), new Shape(x, y, z));
}

// A native group barrier link uses both memory domains in the same uniform call.
export function groupBarrier(symbol: string): string {
    return concat("fn ", concat(symbol, "() { storageBarrier(); workgroupBarrier(); }"));
}
