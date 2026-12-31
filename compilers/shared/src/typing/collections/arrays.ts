import { numericChoices } from "../../types/formation/scalar-choices.js";
import { IdList } from "../../base/identity/list.js";
import { indexLimit } from "../rows/bounds.js";
import { issueCALL02, issueINDEX02, issueUNSAFE02 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { maskedIndex } from "../../types/domains/operators.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    kindChar,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindNever,
    kindUInt32,
    kindUnion,
    kindList,
    kindSlice,
    lengthVaries,
} from "../../types/domains/domains.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import { accepts } from "../../types/relations/relations.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { Calculation, Element, type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";
import { Destination, term } from "../places/findings.js";
import { rights } from "../places/places.js";
import { resolvedType } from "../inputs/static.js";
import { Grant } from "../places/transfers.js";
import { shown } from "../inference/interfaces.js";

function constantWord(rows: TypedRows, operand: ExpressionId): uint32 | null {
    // Only a literal is guaranteed to remain a constant operand in the closed body.
    const mask = rows.expressions.at(operand).meaning;
    return is<Scalar>(mask) && mask.kind.same(kindUInt32) ? mask.bits.word3 : null;
}

function maskedBelow(rows: TypedRows, index: ExpressionId, size: uint32): boolean {
    const op = rows.expressions.at(index).meaning;
    return (
        is<Calculation>(op) &&
        maskedIndex(
            op.operation.operator,
            op.operation.domain,
            constantWord(rows, op.left),
            constantWord(rows, op.right),
            size,
        )
    );
}

// The value as a component of what is made here. Null after a finding.
export function stored(
    context: mut<Context>,
    rows: mut<TypedRows>,
    input: Destination,
    given: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    const grant = Grant.binding(input.storage, input.type);
    const id = shown(context, rows, grant, given, reports);
    const value = rows.expressions.at(id);
    if (is<Faulty>(value.meaning) || !input.fits(context, rows, value.node, value, reports)) {
        return null;
    }
    return grant.accepts(context, rows, id, reports) && settled(context, rows, id, reports) ? id : null;
}

export class Collection implements ImplicitlyCopyable {
    readonly input: Destination;
    private readonly result: TypeId;
    private readonly fill: boolean;

    constructor(input: Destination, result: TypeId, fill: boolean) {
        this.input = input;
        this.result = result;
        this.fill = fill;
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const input = this.input;
        const count = given.count();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(node))) {
            return null;
        }
        let values = new IdList<TypedExpression>();
        let ok = true;
        while (given.count() !== 0 && !reports.stopped()) {
            const id = stored(context, rows, input, given.pop(), reports);
            if (id === null) {
                ok = false;
            } else {
                values.append(id);
            }
        }
        if (!ok || reports.stopped()) {
            return null;
        }
        const array = rows.array(input.type, values, this.fill);
        return rows.expression(node, this.result, array);
    }
}

// Whether `new T[n]()` can give such an element a value: numbers, `boolean`, a type with `null`, and arrays of these.
function starts(context: Context, element: TypeId, reports: mut<Reports>, site: Span): boolean {
    const types = context.headers.types();
    let type = element;
    while (types.kind(type).same(kindArray)) {
        if (types.emptyExtent(types.extent(type))) {
            return true;
        }
        type = types.argument(type, 0);
    }
    const kind = types.kind(type);
    return (
        kind.numeric() ||
        numericChoices(types, context.declared(type), true) !== null ||
        kind.same(kindBoolean) ||
        kind.same(kindChar) ||
        accepts(types, type, types.existingPrimitive(kindAbsence), reports, site)
    );
}

function counted(context: Context, node: NodeId, extent: TypeId, count: uint32, reports: mut<Reports>): boolean {
    const size = context.headers.types().size(extent);
    if (size === null || size === count) {
        return true;
    }
    reports.report(Finding.difference(issueCALL02, context.bindings.syntax().span(node), null, size, count));
    return false;
}

// `new T[n]()`. Every element has the start value of its type.
export function zeros(
    context: mut<Context>,
    node: NodeId,
    target: NodeId,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    const syntax = context.bindings.syntax();
    const site = syntax.span(node);
    if (count !== 0) {
        reports.report(Finding.difference(issueCALL02, site, syntax.span(target), 0, count));
        return null;
    }
    const array = resolvedType(context, target, reports);
    if (array === null) {
        return null;
    }
    const types = context.headers.types();
    const element = types.argument(array, 0);
    const extent = types.extent(array);
    const fill = !types.emptyExtent(extent) && starts(context, element, reports, site);
    if (reports.stopped() || (!fill && !counted(context, node, extent, 0, reports))) {
        return null;
    }
    return new Collection(Destination.value(element, null), array, fill);
}

// The array or list type that this place asks for, or null.
export function wanted(types: Types, expected: TypeId | null): TypeId | null {
    if (expected === null || types.kind(expected).same(kindArray) || types.kind(expected).same(kindList)) {
        return expected;
    }
    let found: TypeId | null = null;
    if (!types.kind(expected).same(kindUnion)) {
        return null;
    }
    for (let i: uint32 = 0; i < types.alternativeCount(expected); i += 1) {
        const arm = types.alternative(expected, i);
        if (!types.kind(arm).same(kindArray) && !types.kind(arm).same(kindList)) {
            continue;
        }
        if (found !== null) {
            return null;
        }
        found = arm;
    }
    return found;
}

// The type of the elements, if the place asks for a slice.
export function lentElement(types: Types, expected: TypeId | null): TypeId | null {
    return expected !== null && types.kind(expected).same(kindSlice) ? types.argument(expected, 0) : null;
}

// What a place asks for that takes a literal in brackets: an array, a list or a slice.
export function asked(types: Types, expected: TypeId): TypeId | null {
    return types.kind(expected).same(kindSlice) ? expected : wanted(types, expected);
}

export function countOf(context: mut<Context>, count: uint32): TypeId {
    return context.headers.editTypes().constant(Scalar.number(domainUInt32, new NumericBits(0, 0, 0, count)));
}

export function arrayOf(context: mut<Context>, element: TypeId, count: uint32): TypeId {
    let inputs = new IdList<TypeRow>();
    inputs.append(element);
    inputs.append(countOf(context, count));
    return context.headers.editTypes().library(kindArray, inputs);
}

// `[a, b]` as an array or a list that the place asks for.
export function placed(
    context: Context,
    node: NodeId,
    array: TypeId,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    const types = context.headers.types();
    if (types.kind(array).same(kindArray) && !counted(context, node, types.extent(array), count, reports)) {
        return null;
    }
    return new Collection(Destination.value(types.argument(array, 0), null), array, false);
}

// `[a, b]` with a known type of the elements, where the place asks for nothing.
export function measured(context: mut<Context>, element: TypeId, count: uint32): Collection {
    return new Collection(Destination.value(element, null), arrayOf(context, element, count), false);
}

// The array of the remaining arguments of a call.
export function gathering(
    context: mut<Context>,
    call: NodeId,
    input: Destination,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    const types = context.headers.types();
    const place = input.element(types);
    if (types.kind(input.type).same(kindSlice)) {
        return new Collection(place, arrayOf(context, place.type, count), false);
    }
    if (types.kind(input.type).same(kindArray) && !counted(context, call, types.extent(input.type), count, reports)) {
        return null;
    }
    return new Collection(place, input.type, false);
}

export class Subscript implements ImplicitlyCopyable {
    readonly node: NodeId;

    private readonly trusted: boolean;

    constructor(node: NodeId, trusted: boolean) {
        this.node = node;
        this.trusted = trusted;
    }

    select(
        context: Context,
        rows: mut<TypedRows>,
        base: ExpressionId,
        index: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const left = rows.expressions.at(base);
        const right = rows.expressions.at(index);
        if (is<Faulty>(left.meaning) || is<Faulty>(right.meaning)) {
            return null;
        }
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const site = syntax.span(left.node);
        const growing = lengthVaries(types.kind(left.type));
        if (this.trusted && !growing && !types.kind(left.type).same(kindArray)) {
            reports.report(Finding.plain(issueUNSAFE02, syntax.span(this.node), null));
            return null;
        }
        if (!growing && !types.kind(left.type).same(kindArray)) {
            reports.report(Finding.difference(issueINDEX02, site, null, "Array", term(context, left.type)));
            return null;
        }
        const extent = growing ? null : types.extent(left.type);
        const domain = types.kind(right.type);
        if (!domain.same(kindUInt32) && !domain.same(kindNever)) {
            reports.report(
                Finding.difference(
                    issueINDEX02,
                    syntax.span(right.node),
                    site,
                    term(context, types.existingPrimitive(kindUInt32)),
                    term(context, right.type),
                ),
            );
            return null;
        }
        const fact = rows.known.constant(rows.expressions, index);
        const known = is<Scalar>(fact) && domain.same(kindUInt32) ? fact.bits.word3 : null;
        const size = extent === null ? null : types.size(extent);
        const finding = indexLimit(syntax, left.node, right.node, size, known);
        if (finding !== null) {
            reports.report(move(finding));
            return null;
        }
        const writable = rights(context, rows, left).writable;
        const access = new Rights(left.node, ownedPassing, writable, false);
        const safe = size !== null && (known !== null || (domain.same(kindUInt32) && maskedBelow(rows, index, size)));
        const bound = safe ? null : growing ? left.type : extent;
        const element = new Element(base, index, known, bound, access);
        const type = types.argument(left.type, 0);
        const id = rows.expression(this.node, type, move(element));
        if (this.trusted) {
            rows.acknowledge(id);
        }
        return id;
    }
}
