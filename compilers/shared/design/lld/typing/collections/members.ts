/** [lld]
 * After field lookup on a subject with evidence, consult ordinary
 * required member lookup. Reading an uncalled method is BODY05
 * with its declaration, as for a concrete member.
 * Owns: Field and method selection from a class and its published header
 * Excludes: Instance numbering
 */

import { design } from "../../design.js";
import { type BoundFamily, type Receiver } from "../inference/interfaces.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { Family, type ValueBinding } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function usable(context: Context, id: DeclarationId, name: NodeId, reports: mut<Reports>): Family | null {
    design();
}

export function member(
    context: Context,
    owner: DeclarationId | null,
    name: NodeId,
    receiver: TypeId | null,
    reports: mut<Reports>,
): Family | null {
    design();
}

export function instanceMember(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): Family | null {
    design();
}

export function inRecord(types: Types, type: TypeId, name: string): boolean {
    design();
}

export class Projector implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly index: boolean;
    readonly changing: boolean;

    constructor(node: NodeId, index: boolean, changing: boolean) {
        design();
    }

    family(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: Receiver,
        reports: mut<Reports>,
    ): Family | BoundFamily | null {
        design();
    }
}

export class SelectField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    readonly changing: boolean;

    constructor(node: NodeId, name: NodeId, changing: boolean) {
        design();
    }

    select(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}

export function valueSite(context: Context, rows: TypedRows, value: ValueBinding): Span | null {
    design();
}

export function callableCore(value: CoreDeclaration): boolean {
    design();
}

export function constructorArity(syntax: Syntax, target: NodeId, expected: uint32, reports: mut<Reports>): boolean {
    design();
}

export function notMade(context: Context, owner: DeclarationId, name: NodeId): Finding {
    design();
}

export function receiverFunction(context: Context, type: TypeId, memberSite: NodeId, name: NodeId): Family | null {
    design();
}
