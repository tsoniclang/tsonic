import { List } from "../platform/list.js";
import type { MethodSelection } from "./operations.js";
import type { Family } from "../binding/links.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { PendingOperands } from "./literals.js";

export class Methods {
    readonly kind: "Methods" = "Methods";
    private readonly first: MethodSelection;
    private rest: List<MethodSelection> | null = null;

    constructor(first: MethodSelection) { this.first = first; }

    append(this: mut<Methods>, selection: MethodSelection): void {
        if (this.rest === null) this.rest = new List<MethodSelection>();
        this.rest.append(selection);
    }

    count(): uint32 { return 1 + (this.rest?.count() ?? 0); }

    method(slot: uint32): MethodSelection {
        if (slot === 0) return this.first;
        if (this.rest === null) throw new RangeError("Invalid method");
        return this.rest.at(slot - 1);
    }

    at(slot: uint32): DeclarationId { return this.method(slot).declaration; }
}

export class JointFamily {
    readonly kind: "JointFamily" = "JointFamily";
    private readonly first: Family;
    private readonly second: Family;

    constructor(first: Family, second: Family) {
        this.first = first;
        this.second = second;
    }

    count(): uint32 { return this.first.count() + this.second.count(); }

    at(position: uint32): DeclarationId {
        const offset = this.first.count();
        return position < offset ? this.first.at(position) : this.second.at(position - offset);
    }
}

export function argumentType(builder: BodyBuilder, node: NodeId): TypeId {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing checked argument");
    return action.type;
}

function rank(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, literals: PendingOperands | null,
    signature: TypeId, slot: uint32, reports: mut<Reports>): uint32 | null {
    const node = syntax.argument(call, slot);
    const formal = types.parameterType(signature, slot);
    const literal = literals?.at(syntax.firstArgument(call) + slot) ?? null;
    if (literal !== null) return literal.rank(types, formal, reports, syntax.span(node));
    const type = argumentType(builder, node);
    if (formal.index() === type.index()) return 0;
    return accepts(types, formal, type, reports, syntax.span(node)) ? 1 : null;
}

export function mismatch(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): uint32 | null {
    const count = types.parameterCount(signature);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (rank(syntax, call, builder, types, literals, signature, slot, reports) === null) return slot;
    }
    return null;
}

export function wrongArgument(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    slot: uint32, definition: NodeId | null, literals: PendingOperands | null): Finding {
    const node = syntax.argument(call, slot);
    const related = definition === null ? null : syntax.span(syntax.parameter(definition, slot));
    return Finding.mismatch("CALL03", syntax.span(node), related, types.kind(types.parameterType(signature, slot)),
        literals?.at(syntax.firstArgument(call) + slot)?.value.form ?? types.kind(argumentType(builder, node)));
}

function dominates(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, left: TypeId, right: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const count = types.parameterCount(left);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return false;
    let strict = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const first = rank(syntax, call, builder, types, literals, left, slot, reports);
        if (reports.stopped()) return false;
        const second = rank(syntax, call, builder, types, literals, right, slot, reports);
        if (reports.stopped()) return false;
        if (first === null || second === null) throw new Error("Inapplicable candidate in ranking");
        if (first > second) return false;
        if (first < second) strict = true;
    }
    return strict;
}

type Candidates = Family | JointFamily | Methods;

export function candidateType(headers: Headers, family: Candidates, slot: uint32): TypeId {
    return family.kind === "Methods" ? family.method(slot).type : headers.callableType(family.at(slot));
}

export function select(syntax: Syntax, call: NodeId, builder: BodyBuilder, headers: Headers, family: Candidates,
    literals: PendingOperands | null, reports: mut<Reports>): uint32 | null {
    const types = headers.types();
    const count = syntax.argumentCount(call);
    const site = syntax.span(call);
    let winner: uint32 | null = null;
    let applicable: Uint32Vector | null = null;
    let rejected: uint32 | null = null;
    let rejectedArgument: uint32 = 0;
    for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
        const declaration = family.at(slot);
        const definition = syntax.definition(declaration.index());
        if (syntax.parameterCount(definition) !== count) continue;
        if (!headers.resolved(declaration)) return null;
        if (syntax.typeParameterCount(definition) !== 0) {
            reports.report(Finding.unselected(syntax.span(syntax.child(call, 0)), syntax.span(syntax.definitionName(definition))));
            return null;
        }
        const signature = candidateType(headers, family, slot);
        const wrong = mismatch(syntax, call, builder, types, signature, literals, reports);
        if (reports.stopped()) return null;
        if (wrong !== null) {
            if (rejected === null) {
                rejected = slot;
                rejectedArgument = wrong;
            }
            continue;
        }
        if (winner === null) {
            winner = slot;
            continue;
        }
        if (applicable === null) {
            applicable = new Uint32Vector(family.count());
            applicable.append(winner);
        }
        applicable.append(slot);
        const current = candidateType(headers, family, winner);
        if (dominates(syntax, call, builder, types, signature, current, literals, reports)) winner = slot;
        if (reports.stopped()) return null;
    }
    if (winner === null) {
        if (rejected === null) {
            const first = syntax.definition(family.at(0).index());
            reports.report(Finding.callArity(site, syntax.span(syntax.definitionName(first)), syntax.parameterCount(first), count));
        } else {
            const failed = family.at(rejected);
            reports.report(wrongArgument(syntax, call, builder, types, candidateType(headers, family, rejected), rejectedArgument,
                syntax.definition(failed.index()), literals));
        }
        return null;
    }
    const signature = candidateType(headers, family, winner);
    if (applicable !== null) {
        for (let index: uint32 = 0; index < applicable.count(); index += 1) {
            const slot = applicable.at(index);
            if (slot === winner) continue;
            const other = family.at(slot);
            if (dominates(syntax, call, builder, types, signature, candidateType(headers, family, slot), literals, reports)) continue;
            if (!reports.stopped()) {
                const name = syntax.definitionName(syntax.definition(other.index()));
                reports.report(Finding.ambiguousCall(site, syntax.span(name)));
            }
            return null;
        }
    }
    return winner;
}

export function commitArguments(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, types: mut<Types>, signature: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    if (literals === null) return true;
    const first = syntax.firstArgument(call);
    for (let slot = first; slot < syntax.childCount(call); slot += 1) {
        const literal = literals.at(slot);
        if (literal === null) continue;
        const destination = types.parameterType(signature, slot - first);
        if (!literal.commit(syntax, builder, types, syntax.child(call, slot), destination, reports)) return false;
    }
    return true;
}

export function argumentsReady(syntax: Syntax, call: NodeId, builder: BodyBuilder, literals: PendingOperands | null): boolean {
    for (let index = syntax.firstArgument(call); index < syntax.childCount(call); index += 1) {
        if ((literals === null || literals.at(index) === null) && builder.action(syntax.child(call, index)) === null) return false;
    }
    return true;
}
