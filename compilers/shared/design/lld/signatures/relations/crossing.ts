/** [lld]
 * Owns: which types a library can be given for a type parameter
 * Excludes: functions as inputs: `signatures/descriptions/callbacks`
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export class Given implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly slot: uint32;
    readonly type: TypeId;

    constructor(owner: DeclarationId, slot: uint32, type: TypeId) {
        design();
    }
}

export function refusedType(bindings: Bindings, headers: Headers, given: Given, described: boolean): string | null {
    design();
}
