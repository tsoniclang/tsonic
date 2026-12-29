/** [lld]
 * Owns: Sizes, offsets and alignment of one closed value class in unsigned bytes
 * Excludes: Which class asks for it
 */

import { design } from "../../design.js";
import { NumericBits } from "../../platform/bits.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function validAlignment(bytes: uint32): boolean {
    design();
}

export function arrayBytes(stride: NumericBits, count: NumericBits, limit: NumericBits): NumericBits | null {
    design();
}

export class PackedField implements ImplicitlyCopyable {
    readonly logical: uint32;
    readonly offset: NumericBits;
    readonly size: NumericBits;
    readonly natural: uint32;
    readonly alignment: uint32;

    constructor(logical: uint32, offset: NumericBits, size: NumericBits, natural: uint32, alignment: uint32) {
        design();
    }
}

export class PackedPlacement {
    readonly type: TypeId;
    readonly cap: uint32;

    constructor(type: TypeId, cap: uint32, outer: uint32, limit: NumericBits) {
        design();
    }

    place(this: mut<PackedPlacement>, logical: uint32, size: NumericBits, natural: uint32): boolean {
        design();
    }

    count(): uint32 {
        design();
    }
    at(written: uint32): PackedField {
        design();
    }
    field(logical: uint32): PackedField {
        design();
    }

    alignment(): uint32 {
        design();
    }
    size(): NumericBits | null {
        design();
    }
    stride(): NumericBits | null {
        design();
    }
}

export class PackedProjection implements ImplicitlyCopyable {
    readonly base: uint32;
    readonly offset: NumericBits;

    constructor(base: uint32, offset: NumericBits) {
        design();
    }

    project(bytes: NumericBits, limit: NumericBits): PackedProjection | null {
        design();
    }

    index(stride: NumericBits, exact: NumericBits | null, limit: NumericBits): PackedProjection | null {
        design();
    }

    aligned(required: uint32): boolean {
        design();
    }
}
