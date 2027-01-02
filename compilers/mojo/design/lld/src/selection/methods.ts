/** [lld] When a method writes through even one carried loan, require writable origin arguments on its receiver. Self has only the general bound. */
/** [lld] Resolve the module of a selected receiver after the family has a home. Accept a method only in that module. */
import type { OutputOrder } from "./exports.js";
import type { borrow } from "@platform/core";
/** [lld] Classify native receiver eligibility once before grouping. Expose collision-free, directly named methods as possible witnesses to layout. Do not qualify an overloaded spelling or a field as a method. */
/** [lld] A method sharing its own independent arguments outside the owner has a module definition. Use the same selected receiver as the first formal. No receiver is duplicated. */
/** [lld] A loan carrier inside a field depends on the origin of Self, just like a nested owner with origin parameters. A shared abstract mutable origin also merges independent mutable fields. Retain their closed receiver and signature at module scope. A single direct pointer and independent shared pointers still admit a method. */
import type { Families } from "../layout/definitions.js";
/** [lld] Place a method on a generic owner only if it has one body for the whole owner group. Keep a narrower specialization as a function with its receiver input. */
/** [lld] Reserve the selected field names in the scope of the struct. Apply value spelling to authored methods and requirements. */
import type { RecordUses } from "./constructors.js";
/** [lld] Reserve a consuming method only when selected operations can unpack this type. */
/** [lld]
 * Owns: Native methods for selected declarations and variants.
 * Excludes: Rescanning element operations or inferring invocation sites.
 */

import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { OutputStructs } from "./structs.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";

/** [lld] The struct that takes the function as a method, or null. A direct loan can use the receiver's field origin. A nested field type parameterized by read or change origins has different native types under Self and at a closed boundary. Keep the original function and closed receiver for that owner. A function that takes over its receiver becomes a `deinit` method only if fields move out of the receiver, because Mojo allows that nowhere else. The receiver inherits the origins of its struct. */
function subject(
    program: Program,
    layout: Layout,
    id: InstanceId,
    used: Uint32Vector,
    records: RecordUses,
): TypeId | null {
    design();
}

/** [lld] Whether the struct gets a method that gives up all fields. It needs an owned field that is not plain. A type with a hook is never taken apart. Loans and planned releases in the fields do not matter. */
function needsTransfer(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] Use the selected host form for each eligible receiver. Only Ordinary can enter method selection. Link selected methods in stable source order before resolving collisions. Keep an authored end hook as a native method on its owner. Call it through that receiver at the selected end. */
export class Methods {
    constructor(
        program: Program,
        candidates: Candidates,
        structs: OutputStructs,
        records: RecordUses,
        families: Families,
    ) {
        design();
    }

    /** [lld] Names of the interface requirements, in the order of the shared layout. */
    requirement(type: TypeId, position: uint32): string {
        design();
    }

    /** [lld] The name of the unpacking method. All members of a shared definition have it if one of them is unpacked. */
    transfer(type: TypeId): string | null {
        design();
    }
    name(id: InstanceId): string | null {
        design();
    }
    first(type: TypeId): uint32 {
        design();
    }
    after(i: uint32): uint32 {
        design();
    }
}

/** [lld] Keep standalone symbols when a routine is needed independently of method syntax. */
export function separate(program: Program): Uint32Vector {
    design();
}

export class Candidates {
    readonly layout: borrow<Layout, layout>;
    readonly witnesses: Uint32Vector;
    constructor(program: Program, layout: Layout, order: OutputOrder, records: RecordUses) {
        design();
    }
    owner(id: InstanceId): TypeId | null {
        design();
    }
}
