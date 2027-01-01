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
        this.origin = origin;
        this.module = module;
        this.name = name;
    }
}

// `content` says whether the function gets or returns a value or a loan. The receiver is input 0.
export class Input implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        this.type = type;
        this.content = content;
    }
}

export class CallSignature implements ImplicitlyCopyable {
    readonly inputs: Run<Input, ProgramPool>;
    // Input 0 is the receiver. An origin counts the inputs after it, and names the receiver by null.
    readonly receiver: boolean;
    readonly result: TypeId;
    readonly content: PassingMode;
    // What a returned loan can refer to, for clients that show or check the contract.
    readonly origins: ResultBindingId;

    constructor(
        inputs: Run<Input, ProgramPool>,
        receiver: boolean,
        result: TypeId,
        content: PassingMode,
        origins: ResultBindingId,
    ) {
        this.inputs = inputs;
        this.receiver = receiver;
        this.result = result;
        this.content = content;
        this.origins = origins;
    }
}
