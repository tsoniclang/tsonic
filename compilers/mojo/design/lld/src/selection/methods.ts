/** [lld]
 * Owns: Native methods for selected declarations and variants.
 * Excludes: Rescanning element operations or inferring invocation sites.
 */

import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import type { HostInstances } from "./kernels.js";
import type { OutputStructs } from "./structs.js";

export class Methods {
    constructor(program: Program, layout: Layout, structs: OutputStructs, variants: HostInstances) {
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
