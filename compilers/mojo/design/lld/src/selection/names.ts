/** [lld]
 * Owns: Native names for selected declarations and variants.
 * Excludes: Rescanning element operations or inferring invocation sites.
 */

import { design } from "../../design.js";
import type { InstanceId, ModuleConstantId } from "@core/storage/key";
import type { origins, owned, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { Layout } from "../layout/layout.js";
import { Callables } from "./callables.js";
import { ClosureNames } from "./closures.js";
import { Methods } from "./methods.js";
import { Constructors } from "./constructors.js";
import { FrameNames } from "./frames.js";
import type { FunctionLinks } from "./links.js";
import { OutputModules } from "./modules.js";
import { OutputStructs } from "./structs.js";

export class OutputNames {
    readonly modules: OutputModules;
    readonly functions: FunctionLinks;
    readonly structs: origins<OutputStructs, order>;
    readonly constructors: Constructors;
    readonly methods: Methods;
    readonly closures: ClosureNames;
    readonly callables: Callables;
    frames: FrameNames;

    /** [lld] Reserve launch names for the selected kernel hosts only. Index by the original instance and resolve each through hostNumber. */
    constructor(
        program: Program,
        order: OutputOrder,
        layout: Layout,
        functions: owned<FunctionLinks>,
        entries: List<Entry>,
    ) {
        design();
    }

    reached(id: InstanceId): boolean {
        design();
    }
    instance(id: InstanceId): string {
        design();
    }
    host(index: uint32): string {
        design();
    }
    constant(id: ModuleConstantId): string {
        design();
    }
}
