import { IdList } from "../../../src/base/identity/list.js";
import { Test } from "../../../src/core/operations/compute.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../../src/core/operations/parts.js";
import type { mut, uint32 } from "../../../src/platform/core.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import type { Draft } from "./bodies.tsonic.js";
import { placeAt, slotAt, typeAt } from "./builder.tsonic.js";
import { add } from "./operations.tsonic.js";

// Operations that take a value apart, and those of a template. A slot that can be missing is one more than its position, or zero.
export function part(draft: mut<Draft>, slot: uint32): void {
    draft.parts.append(slotAt(slot));
}
export function unpacks(draft: mut<Draft>, value: uint32): void {
    const parts = draft.code.pool.run(draft.parts);
    draft.parts.clear();
    add(draft, new Unpack(slotAt(value), parts));
}

export function namedPart(draft: mut<Draft>, position: uint32, slot: uint32): void {
    draft.named.append(draft.code.elements.add(new NamedElement(position, slotAt(slot))));
}
export function otherElements(skipped: uint32, tail: uint32): OtherElements {
    return new OtherElements(skipped === 0 ? null : slotAt(skipped - 1), tail === 0 ? null : slotAt(tail - 1));
}
export function unpacksList(
    draft: mut<Draft>,
    value: uint32,
    count: uint32,
    width: uint32,
    others: OtherElements,
): void {
    const named = draft.code.pool.run(draft.named);
    draft.named.clear();
    add(draft, new UnpackList(slotAt(value), count === 0 ? null : slotAt(count - 1), width, named, others));
}

export function testsShape(draft: mut<Draft>, result: uint32, source: uint32, shape: uint32): void {
    const none = draft.code.pool.run(new IdList<TypeRow>());
    add(draft, new Test(slotAt(result), placeAt(source), none, typeAt(shape), typeAt(shape)));
}
