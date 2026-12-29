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

/** [lld] Use the selected host form for each eligible receiver. Only Ordinary can enter method selection. Keep an authored end hook as a native method on its owner. Call it through that receiver at the selected end. */
export class Methods {
    constructor(program: Program, layout: Layout, structs: OutputStructs) {
        design();
    }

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
