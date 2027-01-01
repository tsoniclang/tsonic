/** [lld]
 * Owns: `CallSignature`, `Input`, `Definition`
 */

import { design } from "../../design.js";
import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { Origin } from "./origin.js";
import type { ModuleId } from "../../source/project.js";
import type { Run, ProgramPool } from "./run.js";
import type { owned, ImplicitlyCopyable } from "../../platform/core.js";
import type { ResultBindingId } from "../../types/rows/origins.js";

export class Definition implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly module: ModuleId;
    readonly name: string;

    constructor(origin: Origin, module: ModuleId, name: owned<string>) {
        design();
    }
}

export class Input implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        design();
    }
}

export class CallSignature implements ImplicitlyCopyable {
    readonly inputs: Run<Input, ProgramPool>;
    readonly receiver: boolean;
    readonly result: TypeId;
    readonly content: PassingMode;
    readonly origins: ResultBindingId;

    constructor(
        inputs: Run<Input, ProgramPool>,
        receiver: boolean,
        result: TypeId,
        content: PassingMode,
        origins: ResultBindingId,
    ) {
        design();
    }
}
