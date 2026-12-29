/** [lld]
 * Data and work: Constructor arity, binder sorts, shape and restrictions
 * Accept an operator requirement with zero or two ordinary type arguments. For zero use the
 * constrained type twice. Resolve both arguments with the declaration's binder identities,
 * including a later result parameter. This is independent of the rules for trailing defaults.
 * Excludes: value argument inference, forming a default
 */

import { design } from "../../design.js";
import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { StaticInput } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type List } from "../../platform/list.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId } from "../../syntax/nodes/node.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";

export class ConstructorUse implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly binder: NodeId;
    readonly parameter: Variable;

    constructor(target: NodeId, binder: NodeId, parameter: Variable) {
        design();
    }
}

export class Application implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly target: NodeId;

    constructor(owner: DeclarationId, target: NodeId, slot: uint32 | null) {
        design();
    }

    first(): uint32 {
        design();
    }
    last(syntax: Syntax): uint32 {
        design();
    }
    site(syntax: Syntax, slot: uint32): NodeId {
        design();
    }
}

export class Kinds {
    applications: List<Application | ConstructorUse>;

    constructor() {
        design();
    }

    declare(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    shape(owner: DeclarationId): uint32 {
        design();
    }

    expect(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        target: NodeId,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    expectDefault(this: mut<Kinds>, bindings: Bindings, binder: NodeId, application: Application): void {
        design();
    }

    staticBinder(node: NodeId): StaticInput | null {
        design();
    }

    binder(node: NodeId): NodeId | null {
        design();
    }

    apply(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        use: ConstructorUse,
        constructor: TypeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
