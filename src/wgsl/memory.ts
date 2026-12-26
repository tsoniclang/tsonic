import { concat, decimal } from "./tree.js";
import { type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import { bytes } from "./layout.js";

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
        return concat(read, concat(concat(concat(concat(concat(concat("\nfn write_", name), "(p:u32, mask:u32, value:u32) {\n  let i = p >> 2u;\n  let shift = (p & 3u) * 8u;\n  var old = atomicLoad(&"), name), "[i]);\n  loop {\n    let next = (old & ~(mask << shift)) | ((value & mask) << shift);\n    let result = atomicCompareExchangeWeak(&"), name), "[i], old, next);\n    if (result.exchanged) { break; }\n    old = result.old_value;\n  }\n}"));
    }
}
