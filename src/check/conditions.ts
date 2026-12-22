import { legacyKind, formLogicalAnd, formLogicalNot, formStrictEqual } from "../syntax/legacy.js";
import { issueBODY03 } from "../diagnostics/codes.js";
import { kindAbsence, kindBoolean, kindInterface, kindNever, kindNominal, kindString, kindUnion, kindVoid } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import { actAndThen, actConditional, actEqual, actNot, actNotEqual, actOrElse } from "./action-kinds.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { mut } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";
import { accepts, joinAbsence } from "../types/relations.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";
import { evaluation } from "./call-actions.js";
import type { Visit } from "./expressions.js";

export function condition(syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId, reports: mut<Reports>): boolean {
    const operand = builder.action(node);
    if (operand === null) return false;
    const kind = types.kind(operand.type);
    if (kind.same(kindBoolean) || kind.same(kindNever)) return true;
    reports.report(Finding.difference(issueBODY03, syntax.span(node), null, "Boolean", typeName(kind)));
    return false;
}

export function logical(syntax: Syntax, builder: mut<BodyBuilder>, types: mut<Types>, visit: Visit, reports: mut<Reports>): Action | null {
    const node = visit.node;
    const kind = legacyKind(syntax, node);
    const left = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    if (kind.same(formLogicalNot)) return left ? evaluation(actNot, types.primitive(kindBoolean)) : null;
    const right = condition(syntax, builder, types, syntax.child(node, 1), reports);
    if (!left || !right) return null;
    return builder.output.ops.addConditional(kind.same(formLogicalAnd) ? actAndThen : actOrElse, types.primitive(kindBoolean), visit.delivery());
}

export function equality(syntax: Syntax, bindings: Bindings, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const kind = types.kind(left.type);
    const other = types.kind(right.type);
    if (kind.same(kindVoid) || other.same(kindVoid)) {
        reports.report(Finding.difference(issueBODY03, syntax.span(kind.same(kindVoid) ? first : second),
            null, "Scalar", "Void"));
        return null;
    }
    if (!kind.same(kindAbsence) && !other.same(kindAbsence) && !kind.same(kindNever) && !other.same(kindNever)) {
        const identity = kind.same(kindNominal) && bindings.hasReferenceDecorator(types.nominalOwner(left.type));
        if (!identity && !kind.same(kindString) && !kind.same(kindBoolean) && !kind.numeric()) {
            reports.report(Finding.difference(issueBODY03, syntax.span(first), null, "Scalar", typeName(kind)));
            return null;
        }
        if (left.type.position !== right.type.position) {
            reports.report(Finding.difference(issueBODY03, syntax.span(second),
                syntax.span(first), typeName(kind), typeName(other)));
            return null;
        }
    }
    const operation = legacyKind(syntax, node).same(formStrictEqual) ? actEqual : actNotEqual;
    return evaluation(operation, types.primitive(kindBoolean));
}

function joinChoice(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
    first: NodeId, left: TypeId, second: NodeId, right: TypeId, expected: TypeId | null, reports: mut<Reports>): TypeId | null {
    const site = syntax.span(node);
    if (accepts(headers.types(), left, right, reports, site)) return left;
    if (reports.stopped()) return null;
    if (accepts(headers.types(), right, left, reports, site)) return right;
    if (reports.stopped()) return null;
    if (expected !== null && (headers.types().kind(expected).same(kindInterface) || headers.types().kind(expected).same(kindUnion))
        && builder.fit(syntax, headers, first, expected, left, null, reports)
        && builder.fit(syntax, headers, second, expected, right, null, reports)) return expected;
    if (reports.stopped() || builder.preparation.pending()) return null;
    return joinAbsence(headers.editTypes(), left, right, reports, site);
}

export function coalesce(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, visit: mut<Visit>,
    reports: mut<Reports>): Action | null {
    const node = visit.node;
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.actionType(first);
    const right = builder.actionType(second);
    if (left === null || right === null) return visit.deferJoin ? visit.retainJoin(syntax, builder) : null;
    const kind = headers.types().kind(left);
    const other = headers.types().kind(right);
    if (kind.same(kindVoid) || other.same(kindVoid)) {
        reports.report(Finding.difference(issueBODY03, syntax.span(kind.same(kindVoid) ? first : second),
            null, "Value", "Void"));
        return null;
    }
    const present = visit.present ?? left;
    const result = kind.same(kindNever) ? left : joinChoice(syntax, builder, headers, node, first, present, second, right, visit.expected, reports);
    if (result === null) {
        if (visit.deferJoin && !reports.stopped()) return visit.retainJoin(syntax, builder);
        if (!reports.stopped()) reports.report(Finding.difference(issueBODY03, syntax.span(second),
            syntax.span(first), typeName(headers.types().kind(present)), typeName(other)));
        return null;
    }
    return builder.output.ops.addCoalesce(result, present, visit.delivery());
}

export function conditional(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, visit: mut<Visit>,
    reports: mut<Reports>): Action | null {
    const node = visit.node;
    const expected = visit.expected;
    const valid = condition(syntax, builder, headers.types(), syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    const first = syntax.child(node, 1);
    const second = syntax.child(node, 2);
    const left = builder.actionType(first);
    const right = builder.actionType(second);
    if (left === null || right === null) return valid && visit.deferJoin ? visit.retainJoin(syntax, builder) : null;
    const type = joinChoice(syntax, builder, headers, node, first, left, second, right, expected, reports);
    if (type === null) {
        if (valid && visit.deferJoin && !reports.stopped()) return visit.retainJoin(syntax, builder);
        if (!reports.stopped()) {
            reports.report(Finding.difference(issueBODY03, syntax.span(second),
                syntax.span(first), typeName(headers.types().kind(left)), typeName(headers.types().kind(right))));
        }
        return null;
    }
    return valid ? builder.output.ops.addConditional(actConditional, type, visit.delivery()) : null;
}
