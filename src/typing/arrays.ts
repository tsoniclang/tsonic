import { IdList } from "../base/id-list.js";
import { indexLimit } from "./bounds.js";
import { issueCALL02, issueINDEX02, issueSIG01, issueSIG03 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { domainUInt32 } from "../names/standard.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindAbsence, kindBoolean, kindFin, kindFixedArray, kindNever, kindUInt32, kindVoid } from "../types/domains.js";
import { modeExact, NumericConversion } from "../types/operators.js";
import { accepts } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import { ownedPassing, type TypeId, type TypeRow } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { TypedRows } from "./body.js";
import { settled } from "./callables.js";
import type { Context } from "./context.js";
import { conversion } from "./conversions.js";
import { Element, type ExpressionId, Faulty, FinFrom, Rights, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { rights } from "./places.js";
import { resolve } from "./static.js";
import { Grant } from "./transfers.js";
import { shown } from "./interfaces.js";

export class Collection implements ImplicitlyCopyable {
    readonly input: Destination;
    private readonly result: TypeId;
    private readonly fill: boolean;
    private readonly finite: TypeId | null;

    constructor(input: Destination, result: TypeId, fill: boolean, finite: TypeId | null) {
        this.input = input;
        this.result = result;
        this.fill = fill;
        this.finite = finite;
    }

    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId | null {
        const input = this.input;
        const count = given.count();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(node))) return null;
        const grant = Grant.binding(ownedPassing, input.type);
        let values = new IdList<TypedExpression>();
        let ok = true;
        while (given.count() !== 0 && !reports.stopped()) {
            const id = shown(context, rows, input.type, given.pop(), reports);
            const value = rows.expressions.at(id);
            if (is<Faulty>(value.meaning) || !input.fits(context, value.node, value.type, reports)
                || !grant.accepts(context, rows, value, reports) || !settled(context, rows, id, reports)) ok = false;
            values.append(id);
        }
        if (!ok || reports.stopped()) return null;
        const finite = this.finite;
        if (finite !== null) {
            const extent = context.headers.types().extent(finite);
            const operation = new NumericConversion(domainUInt32, domainUInt32, modeExact);
            const index = conversion(rows, operation, values.at(0));
            return rows.expression(node, this.result, new FinFrom(index, extent, finite));
        }
        const array = rows.array(input.type, values, this.fill);
        return rows.expression(node, this.result, array);
    }
}

export function array(context: mut<Context>, node: NodeId, target: NodeId, count: uint32,
    reports: mut<Reports>): Collection | null {
    const syntax = context.bindings.syntax();
    const supplied = syntax.childCount(target) - 1;
    if (supplied !== 2) {
        reports.report(Finding.difference(issueSIG03, syntax.span(target), null, 2, supplied));
        return null;
    }
    const first = syntax.child(target, 1);
    const second = syntax.child(target, 2);
    if (!resolve(context, first, reports) || !resolve(context, second, reports)) return null;
    const element = context.headers.typeAt(first);
    const extent = context.headers.typeAt(second);
    if (element === null || extent === null) return null;
    const types = context.headers.types();
    const kind = types.kind(element);
    if (kind.same(kindVoid)) {
        reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(first), null));
        return null;
    }
    const site = context.bindings.syntax().span(node);
    const size = types.size(extent);
    const fill = count === 0 && !types.emptyExtent(extent) && (kind.numeric() || kind.same(kindBoolean)
        || accepts(types, element, types.existingPrimitive(kindAbsence), reports, site));
    if (reports.stopped()) return null;
    if (!fill && size !== null && size !== count) {
        reports.report(Finding.difference(issueCALL02, site, context.bindings.syntax().span(target), size, count));
        return null;
    }
    let inputs = new IdList<TypeRow>();
    inputs.append(element);
    inputs.append(extent);
    const output = context.headers.editTypes().library(kindFixedArray, inputs);
    return new Collection(Destination.parameter(element, target), output, fill, null);
}

export function factory(context: mut<Context>, node: NodeId, callee: NodeId, list: NodeId | null,
    reports: mut<Reports>): Collection | null {
    const syntax = context.bindings.syntax();
    const count: uint32 = list === null ? 0 : syntax.childCount(list);
    if (list === null || count !== 1) {
        reports.report(Finding.difference(issueSIG03, syntax.span(list ?? callee), null, 1, count));
        return null;
    }
    const argument = syntax.child(list, 0);
    if (!resolve(context, argument, reports)) return null;
    const extent = context.headers.typeAt(argument);
    if (extent === null) return null;
    let inputs = new IdList<TypeRow>();
    inputs.append(extent);
    const finite = context.headers.editTypes().library(kindFin, inputs);
    let arms = new IdList<TypeRow>();
    arms.append(finite);
    arms.append(context.headers.types().existingPrimitive(kindAbsence));
    const result = context.headers.editTypes().union(arms, reports, context.bindings.syntax().span(node));
    if (result === null) return null;
    const input = context.headers.types().existingPrimitive(kindUInt32);
    return new Collection(Destination.parameter(input, callee), result, false, finite);
}

export class Subscript implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) { this.node = node; }

    select(context: Context, rows: mut<TypedRows>, base: ExpressionId, index: ExpressionId,
        reports: mut<Reports>): ExpressionId | null {
        const left = rows.expressions.at(base);
        const right = rows.expressions.at(index);
        if (is<Faulty>(left.meaning) || is<Faulty>(right.meaning)) return null;
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const site = syntax.span(left.node);
        if (!types.kind(left.type).same(kindFixedArray)) {
            reports.report(Finding.difference(issueINDEX02, site, null, "FixedArray", typeName(types.kind(left.type))));
            return null;
        }
        const extent = types.extent(left.type);
        const domain = types.kind(right.type);
        const proved = domain.same(kindFin) && types.extent(right.type).same(extent);
        if (!proved && !domain.same(kindUInt32) && !domain.same(kindNever)) {
            reports.report(Finding.difference(issueINDEX02, syntax.span(right.node), site, "UInt32", typeName(domain)));
            return null;
        }
        const fact = rows.known.constant(rows.expressions, index);
        const known = is<Scalar>(fact) && domain.same(kindUInt32) ? fact.bits.low : null;
        const size = types.size(extent);
        const finding = indexLimit(syntax, left.node, right.node, size, known);
        if (finding !== null) {
            reports.report(move(finding));
            return null;
        }
        const writable = rights(context, rows, left).writable;
        const access = new Rights(left.node, ownedPassing, writable, false);
        const bound = proved || (known !== null && size !== null) ? null : extent;
        const element = new Element(base, index, known, bound, access);
        const type = types.argument(left.type, 0);
        return rows.expression(this.node, type, element);
    }
}
