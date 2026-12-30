/** [lld]
 * Owns: Validate the declared types and effects of runtime operations
 *   including the owned task handoff and its ordinary, local stop action.
 * Both task.suspend signatures require any thread and the caller executor.
 * Excludes: Selecting a provider or a runtime implementation
 * Use the declared domain and scoped rights when checking runtime roles. A predicate or constructor
 * argument is not a runtime value and contributes no storage.
 */

import type { RuntimeRole } from "../../source/facts.js";
import { design } from "../../design.js";
import type { ExternalHead } from "./bounded.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { OperationRule } from "../../source/external.js";
import type { Item } from "../../source/items.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export function failureReporter(types: Types, type: TypeId): boolean {
    design();
}

export function frameInstaller(types: Types, type: TypeId): boolean {
    design();
}

export function installer(types: Types, type: TypeId): boolean {
    design();
}

export class RuntimeSignature implements ImplicitlyCopyable {
    readonly key: RuntimeRole;
    readonly declaration: DeclarationId;
    readonly type: TypeId;
    readonly result: TypeId;
    readonly arity: uint32;

    constructor(key: RuntimeRole, declaration: DeclarationId, type: TypeId, result: TypeId, arity: uint32) {
        design();
    }

    matches(bindings: Bindings, types: Types, owner: TypeId | null, receiver: PassingMode | null, item: Item): boolean {
        design();
    }
}

/** [lld]
 * Check owned once-only void actions. In addition to receiver and fresh,
 * accept owner with native failure handling or none with no failure.
 * Both local forms require keeps true and exactly later. Neither permits
 * foreign execution, reentry through the input or a repeated call.
 */
export function callbackContexts(types: Types, head: ExternalHead, item: Item): boolean {
    design();
}

export function runtimeEffects(key: RuntimeRole, effects: OperationRule, reenters: boolean | null): boolean {
    design();
}
