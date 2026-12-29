import { carrierBlock, carrierUnsafeCell, type Carrier } from "@types/rows/carrier";
import { type mut } from "@platform/core";
import type { Kind } from "@types/domains/domains";
import { atomicName } from "../tree/instruction.js";
import type { Tree } from "../tree/tree.js";
import { Type } from "../tree/type.js";

// The pointer case supplies the native pointee, not another address wrapper.
export function representation(
    tree: mut<Tree>,
    row: Carrier,
    kind: Kind,
    element: Type,
    address: boolean,
): Type | null {
    if (carrierBlock.same(row.kind)) {
        return new Type("tsonic_runtime::machine::Block", tree.types.add(element), null, null);
    }
    if (carrierUnsafeCell.same(row.kind)) {
        return new Type("std::cell::UnsafeCell", tree.types.add(element), null, null);
    }
    return wordType(tree, kind, address ? element : null);
}

function wordType(tree: mut<Tree>, kind: Kind, pointee: Type | null): Type | null {
    if (pointee !== null) {
        return new Type("std::sync::atomic::AtomicPtr", tree.types.add(pointee), null, null);
    }
    const name = atomicName(kind);
    return name === null ? null : new Type(name, null, null, null);
}
