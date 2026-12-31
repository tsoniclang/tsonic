/** [lld]
 * Owns: Equations between two types, and the solution so far with the source of each
 * Excludes: Choosing the member of a union
 * Propose only an entire nominal class head of matching kinds and arity after normalization. Fill its
 * arguments by the ordinary equations. A supplied or claim-determined head takes precedence. Never
 * abstract some positions, invert an unknown constructor or drop an original equation. An equality
 * can supply a missing value type when every successful alternative agrees.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";

export class Slot implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly site: NodeId | null;
    readonly literal: boolean;

    constructor(type: TypeId, site: NodeId | null, literal: boolean) {
        design();
    }
}

export class InputEquation implements ImplicitlyCopyable {
    readonly pattern: TypeId;
    readonly actual: TypeId;
    readonly site: NodeId;

    constructor(pattern: TypeId, actual: TypeId, site: NodeId) {
        design();
    }
}

export class Slots {
    filled: uint32;
    clash: NodeId | null;
    unions: List<InputEquation>;
    // [lld] Keep abstract applications with their source in each trial.
    // [lld] Revisit these only in the second choice after direct evidence settles.
    applications: List<InputEquation>;

    constructor(declaration: DeclarationId) {
        design();
    }

    append(this: mut<Slots>, slot: Slot): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Slot {
        design();
    }

    copy(): Slots {
        design();
    }

    takeUnions(this: mut<Slots>): List<InputEquation> {
        design();
    }

    variable(types: Types, pattern: TypeId): uint32 | null {
        design();
    }

    waits(types: Types, pattern: TypeId, site: Span, reports: mut<Reports>): boolean {
        design();
    }

    actuals(): TypeList {
        design();
    }

    bind(this: mut<Slots>, position: uint32, type: TypeId, site: NodeId, literal: boolean): boolean {
        design();
    }
}

export class Equations {
    misfit: boolean;

    constructor(site: NodeId) {
        design();
    }

    add(this: mut<Equations>, pattern: TypeId, actual: TypeId): void {
        design();
    }

    arrow(this: mut<Equations>, context: Context, pattern: TypeId, arrow: NodeId): void {
        design();
    }

    proposeHead(
        this: mut<Equations>,
        context: mut<Context>,
        slots: mut<Slots>,
        equation: InputEquation,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    solve(this: mut<Equations>, context: Context, slots: mut<Slots>, reports: mut<Reports>): boolean {
        design();
    }
}
