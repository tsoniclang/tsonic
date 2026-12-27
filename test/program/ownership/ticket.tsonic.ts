import { Id } from "../../../src/base/identity/id.js";
import { resultOf, returnedTo } from "../../../src/core/bodies/inputs.js";
import { suspends } from "../../../src/core/bodies/walk.js";
import { below, through } from "../../../src/core/operations/compute.js";
import { Advance, Element, Entry, Produce, Scalar } from "../../../src/core/operations/control.js";
import { Block } from "../../../src/core/storage/block.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { uint32 } from "../../../src/platform/core.js";

function request(step: Advance, waits: boolean, restores: boolean): boolean {
    const output = resultOf(step);
    if (output === null || output.position !== 4 || suspends(step) !== waits) return false;
    const source = returnedTo(step);
    if (source === null) return !restores;
    return restores && source.position === 2;
}

export function traversalForms(): boolean {
    const source = new Id<Slot>(2);
    const item = new Id<Slot>(4);
    const end = new Block(8, 1);
    return request(new Advance(source, new Element(item), end), false, false)
        && request(new Advance(source, new Entry(item), end), false, false)
        && request(new Advance(source, new Scalar(item), end), false, false)
        && request(new Advance(source, new Produce(item, false), end), false, true)
        && request(new Advance(source, new Produce(item, true), end), true, true);
}

export function boundaryForms(): boolean {
    const top: uint32 = 0xffff_ffff;
    return !below.permits(0, 0) && through.permits(0, 0)
        && below.permits(2, 3) && through.permits(2, 3)
        && !below.permits(4, 3) && !through.permits(4, 3)
        && !below.permits(top, top) && through.permits(top, top);
}
