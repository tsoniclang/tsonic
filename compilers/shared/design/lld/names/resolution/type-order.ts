/** [lld]
 * Data and work: Iterative dependency order for aliases, constraints and default types, with their circles, and which
 *   names leave arguments out
 * Publish each declaration head before its argument completion step.
 * Order the defaults and conditions together after the heads they name.
 * Only a use leaving out arguments depends on that completion step.
 * A fully supplied recursive use requires just the head.
 * Excludes: rejecting a recursive function
 * Reserve a conditional alias before its dependencies. A reference in a result is a suspended
 * application. Keep immediate cycles in ordinary aliases and direct unfinished domains as errors. A
 * reference naming the head inside its promise alone does not expand it.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { DeclarationId } from "../declarations/declaration.js";
import type { Bindings } from "./scopes.js";

export class ConstructorPlaces {
    constructor() {
        design();
    }

    leavesOut(this: mut<ConstructorPlaces>, bindings: Bindings, name: NodeId): boolean {
        design();
    }
}

export class TypeStep implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly completion: boolean;

    constructor(declaration: DeclarationId, completion: boolean) {
        design();
    }
}

export function typeOrder(bindings: Bindings, reports: mut<Reports>): List<TypeStep> | null {
    design();
}
