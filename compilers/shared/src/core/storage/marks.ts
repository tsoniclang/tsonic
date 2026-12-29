import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";

// A scope and a loop are named by the operations inside them before the row of the scope or loop itself exists.
export class ScopeMark implements ImplicitlyCopyable {
    constructor() {}
}

export class LoopMark implements ImplicitlyCopyable {
    constructor() {}
}

export type ScopeId = Id<ScopeMark>;
export type LoopId = Id<LoopMark>;

// The scope of the root block. It has no `Scope` operation.
export function rootScope(): ScopeId {
    return new Id<ScopeMark>(0);
}
