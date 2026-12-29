/** [lld]
 * Owns: Closure names and module assignment from the reached declarations.
 * Excludes: Tracing the source of a capture.
 */

import { design } from "../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import type { TakenNames } from "./taken.js";
import type { BodyList } from "@program/rows/body-list";

class ClosureName implements ImplicitlyCopyable {
    readonly module: ModuleId;
    readonly name: string;
    readonly environment: string;

    constructor(module: ModuleId, name: string, environment: string) {
        design();
    }
}

export class ClosureNames {
    /** [lld] Reserve an environment from the selected signature.captures and environmentFree answer. */
    constructor(program: Program, order: OutputOrder, bodies: BodyList, names: mut<TakenNames>) {
        design();
    }

    at(id: ClosureId): ClosureName {
        design();
    }
}
