/** [lld] Compute eligible native receivers before the final refinement. Allocate each reached static trait with the other common module names after method selection. */
/** [lld] Allocate kernel host names after the host functions and types have claimed their names. Keep one name per selected launch. */
import type { List } from "@platform/list";

import { Families } from "../layout/definitions.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld] Allocate the function name only on the final host representative. Resolve every closed reference through that representative. Keep the exposed layout set with its names. */
import type { Refusal } from "@program/targets/refusal";
/** [lld] Reject a new public spelling conflict between distinct declarations of one scope. Source specializations, aliases of imports and support bindings are outside this check. The native entry and private symbols use role words when a name is occupied. */
import type { Spelling } from "./spelling.js";
/** [lld] Plan the field operations before allocating constructor and method names. */
/** [lld]
 * Owns: Native names for selected declarations and variants.
 * Excludes: Rescanning element operations or inferring invocation sites.
 */

import { design } from "../../design.js";
import type { InstanceId, ModuleConstantId } from "@core/storage/key";
import type { origins, owned, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { Layout } from "../layout/layout.js";
import { Callables } from "./callables.js";
import { ClosureNames } from "./closures.js";
import { Methods } from "./methods.js";
import { Constructors, RecordUses } from "./constructors.js";
import { FrameNames } from "./frames.js";
import type { FunctionLinks } from "./links.js";
import { OutputModules } from "./modules.js";
import { OutputStructs } from "./structs.js";

export class OutputNames {
    readonly traitNames: List<string>;
    readonly families: origins<Families, program | layout>;
    readonly visible: Uint32Vector;
    readonly spelling: Spelling;
    readonly modules: OutputModules;
    readonly functions: FunctionLinks;
    readonly structs: origins<OutputStructs, order>;
    readonly records: RecordUses;
    readonly constructors: Constructors;
    readonly methods: Methods;
    readonly closures: ClosureNames;
    readonly callables: Callables;
    frames: FrameNames;

    /** [lld] Reserve launch names for the selected kernel hosts only. Index by the original instance and resolve each through hostNumber. */
    constructor(program: Program, order: OutputOrder, layout: Layout, functions: owned<FunctionLinks>) {
        design();
    }

    reached(id: InstanceId): boolean {
        design();
    }
    instance(id: InstanceId): string {
        design();
    }
    chooser(first: InstanceId): string {
        design();
    }

    host(index: uint32): string {
        design();
    }
    constant(id: ModuleConstantId): string {
        design();
    }
}

/** [lld] Compare authored public names within the defining native scope. Keep the first source spelling and identify both names in the refusal on a style-only conflict. */
export function checkPublic(program: Program, order: OutputOrder): Refusal | null {
    design();
}
