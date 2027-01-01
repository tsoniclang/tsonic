/** [lld] Apply value style to each source component first. Retain a ready spelling ahead of transformed competitors, then try the module and file roles through the same style. */
import type { OrderedPositions } from "@base/order/order";
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld] Build the emitted package and relative file from the selected shared path. Reserve all authored paths before naming any displaced file. With a conflicting folder try Module, then File, then number the module name. Resolve Mojo file versus package conflicts once and use the result for both imports and output paths. Native implementation paths keep their source linkage. */
/** [lld]
 * Owns: Module ordering and exports from the closed demand.
 * Excludes: Reselecting entries or inspecting code.
 */

import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { ClosureKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { type borrow, type uint32 } from "@platform/core";
import { type Attribute } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import type { OutputStructs } from "./structs.js";

export class OutputModule {
    readonly module: ModuleId;
    readonly path: string;
    functions: IdList<InstanceKey>;
    constants: IdList<ModuleConstantKey>;
    closures: IdList<ClosureKey>;
    aliases: IdList<Attribute>;

    constructor(module: ModuleId, path: string) {
        design();
    }
}

export class OutputModules {
    constructor(program: Program, order: OutputOrder, structs: OutputStructs) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(file: uint32): borrow<OutputModule, this> {
        design();
    }

    path(module: ModuleId): string {
        design();
    }
}

/** [lld] Stable permutation of declarations or receiver methods by source start. Equal positions preserve the writer's construction order. */
export function sourceOrder(positions: Uint32Vector): OrderedPositions {
    design();
}
