import type { NodeId } from "../../syntax/nodes/node.js";
import type { Id } from "../../base/identity/id.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { issueSUSPEND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { gives, wantedResult } from "../../signatures/inputs/type-syntax.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import { kindCallable, kindUnion } from "../../types/domains/domains.js";
import { ownedPassing, ParameterList, PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { BodyResult } from "../rows/body.js";
import type { Context, Expectation, Output } from "../context/context.js";
import { resolve } from "../inputs/static.js";

// Everything about the arrow is known except its result, which only the body can say.
export class ResultMissing implements ImplicitlyCopyable {
    constructor() {}
}

const resultMissing = new ResultMissing();

// The type of an arrow, or the node whose type is missing. Null after a finding.
export type Signature = TypeId | NodeId | ResultMissing | null;

export class WrittenPart implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;

    constructor(type: TypeId, access: PassingMode) {
        this.type = type;
        this.access = access;
    }
}

function arrowAt(context: Context, node: NodeId): Arrow {
    const data = context.bindings.syntax().production(node);
    if (!is<Arrow>(data)) {
        throw new Error("Expected an arrow");
    }
    return data;
}

// The position after the last parameter is the result.
export function written(context: Context, node: NodeId, position: uint32): WrittenPart | null {
    const syntax = context.bindings.syntax();
    const data = arrowAt(context, node);
    if (position === data.parameters.count) {
        if (data.annotation === null) {
            return null;
        }
        const annotation = data.annotation.of(node);
        const type = context.headers.typeAt(annotation);
        if (type === null) {
            throw new Error("Missing type of an annotation");
        }
        return new WrittenPart(type, new PassingMode(context.headers.loanAccess(annotation)));
    }
    const site = syntax.child(node, data.parameters.first + position);
    const parameter = syntax.production(site);
    if (!is<Parameter>(parameter)) {
        throw new Error("Expected arrow parameter");
    }
    if (parameter.annotation === null) {
        return null;
    }
    const type = context.headers.typeAt(site);
    if (type === null) {
        throw new Error("Missing type of a parameter");
    }
    return new WrittenPart(type, context.headers.parameterAccess(syntax, site));
}

// Gives the types that the arrow writes their static arguments. It comes before `written`. False after a finding.
export function resolveWritten(context: mut<Context>, node: NodeId, reports: mut<Reports>): boolean {
    const data = arrowAt(context, node);
    for (let slot: uint32 = 0; slot < data.parameters.count; slot += 1) {
        const parameter = context.bindings.syntax().child(node, data.parameters.first + slot);
        if (!resolve(context, parameter, reports)) {
            return false;
        }
    }
    return data.annotation === null || resolve(context, data.annotation.of(node), reports);
}

// Whether the source has a type for every parameter and for the result.
export function complete(context: Context, node: NodeId): boolean {
    const syntax = context.bindings.syntax();
    const data = arrowAt(context, node);
    if (data.annotation === null) {
        return false;
    }
    for (let slot: uint32 = 0; slot < data.parameters.count; slot += 1) {
        const parameter = syntax.production(syntax.child(node, data.parameters.first + slot));
        if (!is<Parameter>(parameter)) {
            throw new Error("Expected arrow parameter");
        }
        if (parameter.annotation === null) {
            return false;
        }
    }
    return true;
}

export function parameterCount(context: Context, node: NodeId): uint32 {
    return arrowAt(context, node).parameters.count;
}

// What a look at the body of an arrow starts with.
export class BodyCheck {
    readonly inputs: ParameterList;
    readonly output: Output;
    // Without a result: whether the arrow itself is the evidence, and not only what its body gives.
    readonly whole: boolean;

    constructor(inputs: owned<ParameterList>, output: Output, whole: boolean) {
        this.inputs = move(inputs);
        this.output = output;
        this.whole = whole;
    }

    static signature(context: Context, node: NodeId, type: TypeId): BodyCheck {
        return new BodyCheck(inputsOf(context, type), bodyResult(context, node, type), false);
    }

    static written(context: Context, node: NodeId): BodyCheck {
        return new BodyCheck(writtenInputs(context, node), ownedPassing, true);
    }
}

// The inputs of the arrow, which are all written.
function writtenInputs(context: Context, node: NodeId): ParameterList {
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < parameterCount(context, node); slot += 1) {
        const own = written(context, node, slot);
        if (own === null) {
            throw new Error("Missing type of a parameter");
        }
        items.append(own.type, own.access);
    }
    return move(items);
}

function inputsOf(context: Context, type: TypeId): ParameterList {
    const types = context.headers.types();
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < types.parameterCount(type); slot += 1) {
        const input = types.input(type, slot);
        items.append(input.type, input.access);
    }
    return move(items);
}

export function waits(context: Context, node: NodeId): boolean {
    return arrowAt(context, node).suspension !== null;
}

// The result of the body. An arrow that waits gives a task of it.
function bodyResult(context: Context, node: NodeId, type: TypeId): BodyResult {
    const types = context.headers.types();
    const given = types.resultType(type);
    if (arrowAt(context, node).suspension !== null) {
        return new BodyResult(types.argument(given, 0), ownedPassing, false);
    }
    return new BodyResult(given, new PassingMode(types.resultBinding(type).access), false);
}

function formed(context: mut<Context>, node: NodeId, source: TypeId | null, reports: mut<Reports>): Signature {
    const type = joined(context, node, source, reports);
    const data = arrowAt(context, node);
    const modifier = data.suspension;
    if (modifier === null || !is<Id<TypeRow>>(type) || gives(context.headers.types(), type, modifier)) {
        return type;
    }
    const site = data.annotation === null ? node : data.annotation.of(node);
    const syntax = context.bindings.syntax();
    reports.report(Finding.hinted(issueSUSPEND01, syntax.span(site), modifier.word, wantedResult(modifier)));
    return null;
}

// `source` supplies the parts that are not written.
function joined(context: mut<Context>, node: NodeId, source: TypeId | null, reports: mut<Reports>): Signature {
    const data = arrowAt(context, node);
    const count = data.parameters.count;
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const own = written(context, node, slot);
        if (own !== null) {
            items.append(own.type, own.access);
        } else if (source === null) {
            return context.bindings.syntax().child(node, data.parameters.first + slot);
        } else {
            const input = context.headers.types().input(source, slot);
            items.append(input.type, input.access);
        }
    }
    // The inputs that the arrow leaves out.
    const all = source === null ? count : context.headers.types().parameterCount(source);
    for (let slot = count; slot < all; slot += 1) {
        if (source === null) {
            throw new Error("Expected a type with more inputs");
        }
        const input = context.headers.types().input(source, slot);
        items.append(input.type, input.access);
    }
    const output = written(context, node, count);
    if (output !== null) {
        return context.headers.arrow(context.bindings, node, items, output.type, reports);
    }
    if (source === null) {
        return resultMissing;
    }
    const result = context.headers.types().resultType(source);
    const binding = context.headers.types().resultBindingId(source);
    return context.headers.editTypes().callable(items, result, binding);
}

// How many of the last inputs of the type the arrow does not write. Null if it cannot have the type.
export function leftOut(context: Context, node: NodeId, type: TypeId): uint32 | null {
    const types = context.headers.types();
    if (!types.kind(type).same(kindCallable)) {
        return null;
    }
    const own = parameterCount(context, node);
    const count = types.parameterCount(type);
    return count < own ? null : count - own;
}

// Whether the type has more inputs than the arrow, or an arm of it does.
export function hasLonger(context: Context, node: NodeId, type: TypeId): boolean {
    const types = context.headers.types();
    if (!types.kind(type).same(kindUnion)) {
        return (leftOut(context, node, type) ?? 0) !== 0;
    }
    for (let position: uint32 = 0; position < types.alternativeCount(type); position += 1) {
        const arm = types.alternative(type, position);
        if ((leftOut(context, node, arm) ?? 0) !== 0) {
            return true;
        }
    }
    return false;
}

// The arms of a union that are the signature that they lead to.
class Arms {
    tried: boolean;
    count: uint32;
    type: TypeId | null;

    constructor() {
        this.tried = false;
        this.count = 0;
        this.type = null;
    }
}

// Those with the inputs of the arrow, or the `longer` ones. The work is refused if the reports have stopped.
function armsOf(context: mut<Context>, node: NodeId, union: TypeId, longer: boolean, reports: mut<Reports>): Arms {
    let found = new Arms();
    const count = context.headers.types().alternativeCount(union);
    if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(node))) {
        return move(found);
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const arm = context.headers.types().alternative(union, position);
        const rest = leftOut(context, node, arm);
        if (rest === null || (rest !== 0) !== longer) {
            continue;
        }
        found.tried = true;
        const mark = reports.beginTrial();
        const signature = formed(context, node, arm, reports);
        reports.discardTrial(mark);
        if (reports.stopped()) {
            return move(found);
        }
        if (!is<Id<TypeRow>>(signature) || !signature.same(arm)) {
            continue;
        }
        found.count += 1;
        found.type = arm;
    }
    return move(found);
}

// Exactly one arm has to fit. One with the inputs of the arrow comes before those with more.
function selected(
    context: mut<Context>,
    node: NodeId,
    union: TypeId,
    missing: NodeId | ResultMissing,
    reports: mut<Reports>,
): Signature {
    const exact = armsOf(context, node, union, false, reports);
    if (reports.stopped()) {
        return null;
    }
    if (exact.count === 1) {
        return exact.type;
    }
    if (exact.count !== 0) {
        return node;
    }
    const longer = armsOf(context, node, union, true, reports);
    if (reports.stopped()) {
        return null;
    }
    if (longer.count === 1) {
        return longer.type;
    }
    return exact.tried || longer.tried ? node : missing;
}

// The only arm with more inputs than the arrow, or the arrow if there are several. `other` if there is none.
export function longerArm(
    context: mut<Context>,
    node: NodeId,
    union: TypeId,
    other: TypeId,
    reports: mut<Reports>,
): Signature {
    const longer = armsOf(context, node, union, true, reports);
    if (reports.stopped()) {
        return null;
    }
    if (longer.count > 1) {
        return node;
    }
    return longer.type ?? other;
}

// An arrow whose parts are all written has the type `own`. The expected one can have more inputs.
function extended(
    context: mut<Context>,
    node: NodeId,
    own: TypeId,
    expected: TypeId,
    reports: mut<Reports>,
): Signature {
    if (!hasLonger(context, node, expected)) {
        return own;
    }
    if (!context.headers.types().kind(expected).same(kindUnion)) {
        return formed(context, node, expected, reports);
    }
    for (let position: uint32 = 0; position < context.headers.types().alternativeCount(expected); position += 1) {
        if (context.headers.types().alternative(expected, position).same(own)) {
            return own;
        }
    }
    return longerArm(context, node, expected, own, reports);
}

export function signature(
    context: mut<Context>,
    node: NodeId,
    expected: Expectation,
    reports: mut<Reports>,
): Signature {
    const own = formed(context, node, null, reports);
    if (own === null || expected === null) {
        return own;
    }
    if (is<Id<TypeRow>>(own)) {
        return extended(context, node, own, expected, reports);
    }
    if (context.headers.types().kind(expected).same(kindUnion)) {
        return selected(context, node, expected, own, reports);
    }
    return leftOut(context, node, expected) === null ? own : formed(context, node, expected, reports);
}
