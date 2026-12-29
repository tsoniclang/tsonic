/** [lld]
 * Owns: `ScopeMark`, `LoopMark`: identities of scopes and loops
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";

export class ScopeMark implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class LoopMark implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type ScopeId = Id<ScopeMark>;
export type LoopId = Id<LoopMark>;

export function rootScope(): ScopeId {
    design();
}
