/** [lld]
 * Owns: The signature of an operation with a fresh or receiver region
 * Excludes: Where the token is used
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Item } from "../../source/items.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export class ExternalHead implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly signature: TypeId;
    readonly owner: TypeId | null;
    readonly receiver: PassingMode | null;

    constructor(declaration: DeclarationId, signature: TypeId, owner: TypeId | null, receiver: PassingMode | null) {
        design();
    }
}

export function boundedSignature(
    bindings: Bindings,
    types: Types,
    head: ExternalHead,
    item: Item,
    reports: mut<Reports>,
): boolean {
    design();
}
