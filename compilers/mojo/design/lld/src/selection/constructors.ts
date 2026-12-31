/** [lld]
 * Owns: Naming selected constructors by the declared receiver and instance.
 * Excludes: Prescanning builds for structural constructor demand.
 */

import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import type { OutputOrder } from "./exports.js";
import type { TypeId } from "@types/rows/type-rows";

export class Constructors {
    constructor(program: Program, order: OutputOrder, layout: Layout) {
        design();
    }

    type(id: InstanceId): TypeId | null {
        design();
    }

    number(id: InstanceId): uint32 {
        design();
    }
    first(type: TypeId): InstanceId | null {
        design();
    }
    after(id: InstanceId): InstanceId | null {
        design();
    }

    /** [lld] Reserve an all-fields overload after the authored constructors. */
    whole(type: TypeId): uint32 | null {
        design();
    }
}
