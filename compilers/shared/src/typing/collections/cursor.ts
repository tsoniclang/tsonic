import { memberClaims, projectMember } from "../inputs/callee.js";
import { IdList } from "../../base/identity/list.js";
import { issueLOOP03 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type SlotOperator, slotIterate, slotNext } from "../../syntax/tokens/operators.js";
import { kindAbsence, kindInterface, kindNever, kindNominal, kindVariable } from "../../types/domains/domains.js";
import { partitionAbsence } from "../../types/relations/patterns.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { fail } from "../branches/exits.js";
import { Attempt } from "../context/attempt.js";
import type { Context } from "../context/context.js";
import { Inference } from "../inference/inference.js";
import { requiredHeader } from "../inference/interfaces.js";
import { Callee, PartialCall } from "../inputs/callee.js";
import { term } from "../places/findings.js";
import type { TypedRows } from "../rows/body.js";
import type { ExpressionId, TypedExpression } from "../rows/expressions.js";
import { CursorCalls } from "../rows/statements.js";
import type { Selected } from "../rows/targets.js";

// Each bound is a distinct proof, even when two requirements have the same signature.
class Hooks implements ImplicitlyCopyable {
    readonly receiver: TypeId;
    private readonly key: SlotOperator;
    private readonly node: NodeId;

    constructor(receiver: TypeId, key: SlotOperator, node: NodeId) {
        this.receiver = receiver;
        this.key = key;
        this.node = node;
    }

    private add(
        context: mut<Context>,
        choices: mut<List<Callee>>,
        owner: DeclarationId,
        head: TypeId | null,
        reports: mut<Reports>,
    ): void {
        const family = context.bindings.operatorFamily(owner, this.key);
        if (
            family === null ||
            !reports.admitWork(chargeCandidate, family.count(), context.bindings.syntax().span(this.node))
        ) {
            return;
        }
        for (let index: uint32 = 0; index < family.count(); index += 1) {
            const method = context.bindings.overload(family, index);
            const header = context.headers.at(method);
            if (!is<CallableHeader>(header)) {
                continue;
            }
            if (head === null) {
                appendRow(choices, new Callee(method, this.receiver, header, null, null));
            } else {
                const bound = projectMember(context, this.receiver, head, method, reports);
                if (bound === null) {
                    continue;
                }
                appendRow(
                    choices,
                    new Callee(method, this.receiver, requiredHeader(context, bound, header), head, null),
                );
            }
        }
    }

    candidates(context: mut<Context>, reports: mut<Reports>): List<Callee> {
        let choices = createList<Callee>();
        const types = context.headers.types();
        const kind = types.kind(this.receiver);
        if (kind.same(kindNominal) || kind.same(kindInterface)) {
            const owner = types.nominalOwner(this.receiver);
            this.add(context, choices, owner, null, reports);
        } else if (kind.same(kindVariable)) {
            const subject = context.declared(this.receiver);
            const claims = memberClaims(context, subject, this.node, reports);
            for (let i: uint32 = 0; i < claims.count() && !reports.stopped(); i += 1) {
                const contract = claims.at(i);
                const owner = context.headers.types().nominalOwner(contract);
                this.add(context, choices, owner, contract, reports);
            }
        }
        return move(choices);
    }
}

function resolve(
    context: mut<Context>,
    callee: Callee,
    rows: mut<TypedRows>,
    receiver: ExpressionId,
    reports: mut<Reports>,
): Selected | null {
    const node = rows.expressions.at(receiver).node;
    const result = callee.select(context, node, receiver, reports);
    if (!is<PartialCall>(result)) {
        return result;
    }
    const inference = new Inference(context.headers.types(), result, new IdList<TypeRow>());
    return inference.complete(context, rows, node, reports);
}

function call(context: Context, rows: mut<TypedRows>, receiver: ExpressionId, target: Selected): ExpressionId {
    const node = rows.expressions.at(receiver).node;
    const meaning = rows.call(target, receiver, new IdList<TypedExpression>(), null, false);
    const id = rows.expression(node, context.headers.types().resultType(target.header.signature), move(meaning));
    rows.fail(id);
    return id;
}

class Pair implements ImplicitlyCopyable {
    readonly iterate: Callee;
    readonly next: Callee;

    constructor(iterate: Callee, next: Callee) {
        this.iterate = iterate;
        this.next = next;
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        source: ExpressionId,
        reports: mut<Reports>,
    ): CursorCalls | null {
        const node = rows.expressions.at(source).node;
        const first = resolve(context, this.iterate, rows, source, reports);
        if (first === null) {
            return null;
        }
        const cursor = call(context, rows, source, first);
        const second = resolve(context, this.next, rows, cursor, reports);
        if (second === null) {
            return null;
        }
        const next = call(context, rows, cursor, second);
        const result = rows.expressions.at(next).type;
        const site = context.bindings.syntax().span(node);
        const split = partitionAbsence(context.headers.editTypes(), result, reports, site);
        const types = context.headers.types();
        if (
            split === null ||
            !types.kind(split.matched).same(kindAbsence) ||
            types.kind(split.remaining).same(kindNever)
        ) {
            return null;
        }
        const lent = types.resultBinding(second.header.signature).access.read();
        return new CursorCalls(cursor, next, split.remaining, lent);
    }
}

// Count applicable pairs, not just the constructors. Trials leave no calls or findings in the body.
function select(context: mut<Context>, rows: mut<TypedRows>, source: ExpressionId, reports: mut<Reports>): Pair | null {
    const value: TypedExpression = rows.expressions.at(source);
    const node = value.node;
    const constructors = new Hooks(value.type, slotIterate, node).candidates(context, reports);
    let chosen: Pair | null = null;
    for (let i: uint32 = 0; i < rowCount(constructors) && !reports.stopped(); i += 1) {
        const make = rowAt(constructors, i);
        const trial = new Attempt(context, rows, reports);
        const target = resolve(context, make, rows, source, reports);
        if (!trial.discard(context, rows, reports) || target === null) {
            continue;
        }
        const type = context.headers.types().resultType(target.header.signature);
        const advances = new Hooks(type, slotNext, node).candidates(context, reports);
        for (let j: uint32 = 0; j < rowCount(advances) && !reports.stopped(); j += 1) {
            const pair = new Pair(make, rowAt(advances, j));
            const attempt = new Attempt(context, rows, reports);
            const valid = pair.apply(context, rows, source, reports);
            if (!attempt.discard(context, rows, reports) || valid === null) {
                continue;
            }
            if (chosen !== null) {
                return null;
            }
            chosen = pair;
        }
    }
    return chosen;
}

export function cursorOf(
    context: mut<Context>,
    rows: mut<TypedRows>,
    source: ExpressionId,
    reports: mut<Reports>,
): CursorCalls | null {
    const value: TypedExpression = rows.expressions.at(source);
    const site = context.bindings.syntax().span(value.node);
    const pair = select(context, rows, source, reports);
    if (reports.stopped()) {
        return null;
    }
    if (pair === null) {
        reports.report(Finding.difference(issueLOOP03, site, null, "Iterable", term(context, value.type)));
        return null;
    }
    const calls = pair.apply(context, rows, source, reports);
    if (context.exits.active) {
        fail(context, site, reports);
    }
    return calls;
}
