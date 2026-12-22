import type { TypeId } from "../base/ids.js";
import type { Run } from "../core/run.js";
import type { ImplicitlyCopyable } from "../platform/core.js";
import type { ResultBindingId } from "../types/origins.js";
import type { PassingMode } from "../types/type-rows.js";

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
    readonly inputs: Run<Input>;
    readonly result: TypeId;
    readonly content: PassingMode;
    // What a returned loan can refer to, for clients that show or check the contract.
    readonly origins: ResultBindingId;

    constructor(inputs: Run<Input>, result: TypeId, content: PassingMode, origins: ResultBindingId) {
        this.inputs = inputs;
        this.result = result;
        this.content = content;
        this.origins = origins;
    }
}
