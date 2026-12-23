import type { NodeId } from "../syntax/node.js";
import type { Id } from "../base/id.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueSUSPEND01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { gives } from "../signatures/type-syntax.js";
import { Parameter } from "../syntax/declaration.js";
import { Arrow } from "../syntax/expression.js";
import { kindCallable, kindUnion } from "../types/domains.js";
import { ownedPassing, ParameterList, PassingMode, type TypeId, type TypeRow } from "../types/type-rows.js";
import { BodyResult } from "./body.js";
import type { Context, Expectation, Output } from "./context.js";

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
    readonly node: NodeId;

    constructor(type: TypeId, access: PassingMode, node: NodeId) {
        this.type = type;
        this.access = access;
        this.node = node;
    }
}

function arrowAt(context: Context, node: NodeId): Arrow {
    const data = context.bindings.syntax().production(node);
    if (!is<Arrow>(data)) throw new Error("Expected an arrow");
    return data;
}

// The position after the last parameter is the result.
export function written(context: Context, node: NodeId, position: uint32): WrittenPart | null {
    const syntax = context.bindings.syntax();
    const data = arrowAt(context, node);
    if (position === data.parameters.count) {
        if (data.annotation === null) return null;
        const annotation = data.annotation.of(node);
        const type = context.headers.typeAt(annotation);
        if (type === null) throw new Error("Missing type of an annotation");
        return new WrittenPart(type, new PassingMode(context.headers.loanAccess(annotation)), annotation);
    }
    const site = syntax.child(node, data.parameters.first + position);
    const parameter = syntax.production(site);
    if (!is<Parameter>(parameter)) throw new Error("Expected arrow parameter");
    if (parameter.annotation === null) return null;
    const type = context.headers.typeAt(site);
    if (type === null) throw new Error("Missing type of a parameter");
    return new WrittenPart(type, context.headers.parameterAccess(syntax, site), site);
}

export function complete(context: Context, node: NodeId): boolean {
    const count = arrowAt(context, node).parameters.count;
    for (let position: uint32 = 0; position <= count; position += 1) if (written(context, node, position) === null) return false;
    return true;
}

export function parameterCount(context: Context, node: NodeId): uint32 { return arrowAt(context, node).parameters.count; }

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
        if (own === null) throw new Error("Missing type of a parameter");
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

export function waits(context: Context, node: NodeId): boolean { return arrowAt(context, node).suspension !== null; }

// The result of the body. An arrow that waits gives a task of it.
function bodyResult(context: Context, node: NodeId, type: TypeId): BodyResult {
    const types = context.headers.types();
    const given = types.resultType(type);
    if (arrowAt(context, node).suspension !== null) return new BodyResult(types.argument(given, 0), ownedPassing, false);
    return new BodyResult(given, new PassingMode(types.resultBinding(type).access), false);
}

function formed(context: mut<Context>, node: NodeId, source: TypeId | null, reports: mut<Reports>): Signature {
    const type = joined(context, node, source, reports);
    const data = arrowAt(context, node);
    const modifier = data.suspension;
    if (modifier === null || !is<Id<TypeRow>>(type) || gives(context.headers.types(), type, modifier)) return type;
    const site = data.annotation === null ? node : data.annotation.of(node);
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueSUSPEND01, syntax.span(site), modifier.word));
    return null;
}

// `source` supplies the parts that are not written.
function joined(context: mut<Context>, node: NodeId, source: TypeId | null, reports: mut<Reports>): Signature {
    const data = arrowAt(context, node);
    const count = data.parameters.count;
    let items = new ParameterList();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const own = written(context, node, slot);
        if (own !== null) items.append(own.type, own.access);
        else if (source === null) return context.bindings.syntax().child(node, data.parameters.first + slot);
        else {
            const input = context.headers.types().input(source, slot);
            items.append(input.type, input.access);
        }
    }
    const output = written(context, node, count);
    if (output !== null) return context.headers.arrow(context.bindings, node, items, output.type, reports);
    if (source === null) return resultMissing;
    const result = context.headers.types().resultType(source);
    const binding = context.headers.types().resultBindingId(source);
    return context.headers.editTypes().callable(items, result, binding);
}

function supplies(context: Context, node: NodeId, type: TypeId): boolean {
    const types = context.headers.types();
    return types.kind(type).same(kindCallable) && types.parameterCount(type) === arrowAt(context, node).parameters.count;
}

// Exactly one arm has to be the signature that it leads to.
function selected(context: mut<Context>, node: NodeId, union: TypeId, missing: NodeId | ResultMissing, reports: mut<Reports>): Signature {
    const count = context.headers.types().alternativeCount(union);
    if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(node))) return null;
    let found: TypeId | null = null;
    let tried = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const arm = context.headers.types().alternative(union, position);
        if (!supplies(context, node, arm)) continue;
        tried = true;
        const mark = reports.beginTrial();
        const signature = formed(context, node, arm, reports);
        reports.discardTrial(mark);
        if (reports.stopped()) return null;
        if (!is<Id<TypeRow>>(signature) || !signature.same(arm)) continue;
        if (found !== null) return node;
        found = arm;
    }
    if (found !== null) return found;
    return tried ? node : missing;
}

export function signature(context: mut<Context>, node: NodeId, expected: Expectation, reports: mut<Reports>): Signature {
    const own = formed(context, node, null, reports);
    if (own === null || is<Id<TypeRow>>(own) || expected === null) return own;
    if (context.headers.types().kind(expected).same(kindUnion)) return selected(context, node, expected, own, reports);
    return supplies(context, node, expected) ? formed(context, node, expected, reports) : own;
}
