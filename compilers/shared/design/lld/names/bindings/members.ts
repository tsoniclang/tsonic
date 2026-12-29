/** [lld]
 * Data and work: Fields and slots, instance and static members, constants of a class, operator groups, and the
 *   families of constructors, methods, static functions and of members without a body, also without the private ones
 * Excludes: receiver typing
 */

import { design } from "../../design.js";
import type { CoreCatalog } from "../declarations/core.js";
import { Arena } from "../../base/identity/arena.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { SlotOperator } from "../../syntax/tokens/operators.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Declaration, type DeclarationId } from "../declarations/declaration.js";
import { Heads } from "./heads.js";
import { Families, Family } from "../declarations/symbol.js";

export class OperatorGroup implements ImplicitlyCopyable {
    readonly slot: SlotOperator;
    readonly family: Family;

    constructor(slot: SlotOperator, family: Family) {
        design();
    }
}

export class Operators {
    constructor() {
        design();
    }

    register(
        this: mut<Operators>,
        heads: mut<Heads>,
        owner: DeclarationId,
        method: DeclarationId,
        slot: SlotOperator,
    ): void {
        design();
    }

    method(id: DeclarationId): OperatorGroup | null {
        design();
    }

    family(owner: DeclarationId, operator: SlotOperator): Family | null {
        design();
    }
}

export class Members {
    constructor() {
        design();
    }

    family(id: DeclarationId): Family {
        design();
    }

    declare(
        this: mut<Members>,
        syntax: Syntax,
        id: DeclarationId,
        row: Declaration,
        store: mut<Families>,
    ): DeclarationId | null {
        design();
    }

    fieldCount(owner: DeclarationId): uint32 {
        design();
    }

    field(owner: DeclarationId, slot: uint32): DeclarationId {
        design();
    }

    position(owner: DeclarationId, field: DeclarationId): uint32 {
        design();
    }

    initializer(owner: DeclarationId): DeclarationId | null {
        design();
    }

    openFamily(syntax: Syntax, id: DeclarationId): Family | null {
        design();
    }

    lookup(syntax: Syntax, owner: DeclarationId, site: NodeId, shared: boolean): DeclarationId | null {
        design();
    }

    shared(syntax: Syntax, owner: DeclarationId, label: string): DeclarationId | null {
        design();
    }
}

export class Declarations {
    rows: Arena<Declaration>;
    members: Members;
    heads: Heads;

    constructor(syntax: Syntax, core: owned<CoreCatalog>) {
        design();
    }

    append(this: mut<Declarations>, syntax: Syntax): void {
        design();
    }

    withdraw(this: mut<Declarations>, count: uint32): void {
        design();
    }

    collect(this: mut<Declarations>, syntax: Syntax, reports: mut<Reports>): boolean {
        design();
    }
}
