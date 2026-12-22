import { Kind, kindBoolean, kindNever, kindNominal, kindUInt32, kindVoid, numeric, floating } from "../types/domains.js";
import { legacyUngroup, type SyntaxForm, formAmpAssign, formMinusAssign, formPercentAssign, formPipeAssign,
    formPlusAssign, formShiftLeftAssign, formShiftRightAssign, formSlashAssign, formStarAssign,
    formXorAssign } from "../syntax/legacy.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueBODY02, issueBODY03, issueFIELD06, issueNUM04 } from "../diagnostics/codes.js";
import { type NumericDomain } from "../names/standard.js";
import { typeName } from "../types/type-names.js";
import { actArithmetic, actCompound, actFieldPlace, actIndexPlace, actLocalPlace, actOperatorCall, actOperatorUpdate,
    actParameterPlace, actPayloadPlace } from "./action-kinds.js";
import { valueMode } from "../types/origins.js";
import type { Family } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import { sameOperatorFamily } from "../binding/binding-rows.js";
import type { Headers } from "../signatures/headers.js";
import { type PendingOperands, resolveOperands } from "./literals.js";
import type { LocalFlow } from "./locals.js";
import { type Alternatives, argumentsReady, Candidates, commitSelection, rankCandidates } from "./selection.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../base/ids.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { comparison, integerOnly, type NumericOperator, operatorSlot, shift, type SlotOperator, opAdd, opSubtract,
    opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor, opShiftLeft, opShiftRight } from
    "../types/operators.js";
import { move, Error, type mut } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";
import { widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";

export function updateOperator(kind: SyntaxForm): NumericOperator | null {
    if (kind.same(formPlusAssign)) return opAdd;
    if (kind.same(formMinusAssign)) return opSubtract;
    if (kind.same(formStarAssign)) return opMultiply;
    if (kind.same(formSlashAssign)) return opDivide;
    if (kind.same(formPercentAssign)) return opRemainder;
    if (kind.same(formAmpAssign)) return opBitAnd;
    if (kind.same(formPipeAssign)) return opBitOr;
    if (kind.same(formXorAssign)) return opBitXor;
    if (kind.same(formShiftLeftAssign)) return opShiftLeft;
    if (kind.same(formShiftRightAssign)) return opShiftRight;
    return null;
}

function slotFamily(bindings: Bindings, types: Types, builder: BodyBuilder, node: NodeId, operator: SlotOperator): Family | null {
    const operand = builder.action(node);
    if (operand === null || !types.kind(operand.type).same(kindNominal)) return null;
    return bindings.operatorFamily(types.nominalOwner(operand.type), operator);
}

export function candidatesFor(syntax: Syntax, bindings: Bindings, types: Types, builder: BodyBuilder, node: NodeId,
    operator: SlotOperator, reports: mut<Reports>): Candidates | null {
    const left = slotFamily(bindings, types, builder, syntax.child(node, 0), operator);
    const right = slotFamily(bindings, types, builder, syntax.child(node, 1), operator);
    const first = left ?? right;
    if (first === null) return null;
    const second = left === null || right === null || sameOperatorFamily(left, right) ? null : right;
    const family = Candidates.declarations(first, second);
    return reports.admitWork(chargeCandidate, family.count(), syntax.span(node)) ? move(family) : null;
}

function callSlot(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId, operator: SlotOperator,
    candidates: Candidates, literals: PendingOperands | null, update: boolean,
    locals: mut<LocalFlow>, reports: mut<Reports>): Action | null {
    if (!argumentsReady(syntax, node, builder, literals)) return null;
    let alternatives: Alternatives | null = null;
    const winner = rankCandidates(syntax, node, builder, headers, candidates, literals, alternatives, locals, reports);
    if (winner === null) return null;
    const declaration = candidates.at(builder.bindings, winner.position);
    const signature = winner.signature;
    if (!commitSelection(syntax, node, builder, headers, candidates, literals, winner, false, reports)) return null;
    if (winner.actuals !== null) builder.demand(syntax, node);
    const result = headers.types().resultType(signature);
    if (!update) return builder.output.ops.addSlotCall(actOperatorCall, result, operator, declaration, signature, winner.actuals);
    const first = syntax.child(node, 0);
    const destination = builder.actionType(first);
    if (destination === null) throw new Error("Missing update destination");
    if (!builder.fit(syntax, headers, node, destination, result, valueMode, reports)) {
        if (!reports.stopped()) reports.report(Finding.difference(issueBODY02, syntax.span(node),
            syntax.span(first), typeName(headers.types().kind(destination)), typeName(headers.types().kind(result))));
        return null;
    }
    return builder.output.ops.addSlotCall(actOperatorUpdate, headers.editTypes().primitive(kindVoid), operator, declaration, signature, winner.actuals);
}

export function arithmetic(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>,
    node: NodeId, operator: NumericOperator, literals: PendingOperands | null, expected: TypeId | null,
    checked: boolean, update: boolean, family: Candidates | null,
    locals: mut<LocalFlow>, reports: mut<Reports>): Action | null {
    const first = syntax.child(node, 0);
    if (update) {
        const place = builder.action(legacyUngroup(syntax, first));
        if (place === null && (literals === null || !literals.hasLiteral(0))) return null;
        if (!builder.preparation.trial() && (place === null || (!place.kind.same(actPayloadPlace) && !place.kind.same(actIndexPlace)
            && !place.kind.same(actLocalPlace) && !place.kind.same(actFieldPlace) && !place.kind.same(actParameterPlace)))) {
            reports.report(Finding.plain(issueFIELD06, syntax.span(first), null));
            return null;
        }
    }
    if (family !== null) {
        const slot = operatorSlot(operator);
        if (slot === null) throw new Error("Unexpected operator family");
        return callSlot(syntax, headers, builder, node, slot, family, literals, update, locals, reports);
    }
    if (literals !== null) {
        resolveOperands(syntax, builder, headers.editTypes(), node, literals, expected, operator, reports);
        if (reports.stopped()) return null;
    }
    const left = builder.action(first);
    if (left === null) return null;
    const second = syntax.childCount(node) === 2 ? syntax.child(node, 1) : null;
    const right = second === null ? null : builder.action(second);
    if (second !== null && right === null) return null;
    const firstKind = headers.types().kind(left.type);
    const secondKind = right === null ? null : headers.types().kind(right.type);
    let domain = numeric(firstKind);
    if (firstKind.same(kindNever)) {
        if (secondKind !== null && !shift(operator)) domain = numeric(secondKind);
        if (domain === null && expected !== null && !comparison(operator)) domain = numeric(headers.types().kind(expected));
    }
    if (domain === null || (integerOnly(operator) && floating(domain))) {
        reports.report(Finding.difference(issueBODY03, syntax.span(first),
            null, integerOnly(operator) ? "Integer" : "Numeric", typeName(firstKind)));
        return null;
    }
    const required = shift(operator) ? kindUInt32 : new Kind(domain);
    if (second !== null && secondKind !== null && !secondKind.same(kindNever) && !secondKind.same(required)) {
        reports.report(Finding.difference(issueBODY03, syntax.span(second),
            syntax.span(first), typeName(required), typeName(secondKind)));
        return null;
    }
    const result = update ? kindVoid : comparison(operator) ? kindBoolean : new Kind(domain);
    return builder.output.ops.addArithmetic(update ? actCompound : actArithmetic, operator, domain, headers.editTypes().primitive(result), checked);
}

export function checkCount(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, facts: mut<ScalarFacts>, site: NodeId,
    domain: NumericDomain, reports: mut<Reports>): boolean {
    const count = syntax.child(site, 1);
    const fact = facts.operand(syntax, builder, headers, count, reports);
    if (fact === null) return false;
    const value = fact.number();
    if (value === null) return true;
    if (!value.kind.same(kindUInt32)) throw new Error("Expected a uint32 count");
    const width = widthOf(domain);
    if (value.bits.low < width) return true;
    reports.report(Finding.difference(issueNUM04, syntax.span(count),
        syntax.span(syntax.child(site, 0)), width - 1, value.bits.low));
    return false;
}
