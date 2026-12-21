import { Activation } from "./execute.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { Action } from "../check/operations.js";
import type { NodeId, TypeId } from "../model/ids.js";
import type { NumericFault } from "../model/operators.js";
import { ChargeSite } from "../model/limits.js";
import type { Span } from "../model/span.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { FloatCodec } from "../platform/ieee.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { calculate, convert, equalNumbers } from "../types/arithmetic.js";
import { numeric, type Types } from "../types/formation.js";
import type { NumericBits } from "../types/numbers.js";
import { ConstantNumber, ConstantText, type ScalarValue as Scalar } from "./value.js";

type Fact = Scalar | "Dynamic" | "Fault";

function number(value: Scalar): NumericBits {
    if (value === true || value === false || value === "Absence" || value.kind !== "Number") {
        throw new Error("Expected numeric operand");
    }
    return value.bits;
}

function result(types: Types, action: Action, value: NumericBits | boolean | NumericFault): Scalar | NumericFault {
    if (value === "Overflow" || value === "ZeroDivisor" || value === "ShiftRange" || value === "ConversionRange") return value;
    if (value === true || value === false) return value;
    const domain = action.kind === "Compound" ? action.domain : numeric(types.kind(action.type));
    if (domain === null) throw new Error("Missing numeric result domain");
    return new ConstantNumber(domain, value);
}

function equal(types: Types, first: Action, left: Scalar, right: Scalar, codec: mut<FloatCodec>): boolean {
    if (left === "Absence" || right === "Absence" || left === true || left === false || right === true || right === false) {
        return left === right;
    }
    if (left.kind === "Text") return right.kind === "Text" && left.value === right.value;
    const domain = numeric(types.kind(first.type));
    if (domain === null || right.kind !== "Number") throw new Error("Wrong equality operands");
    return equalNumbers(left.bits, right.bits, domain, codec);
}

function matches(types: Types, matched: TypeId, value: Scalar, site: ChargeSite, reports: mut<Reports>): boolean | null {
    const kind = value === true || value === false ? "Boolean" : value === "Absence" ? value
        : value.kind === "Text" ? "String" : value.domain;
    if (types.kind(matched) !== "Union") return types.kind(matched) === kind;
    for (let index: uint32 = 0; index < types.alternativeCount(matched); index += 1) {
        if (!reports.admitOperation(site)) return null;
        if (types.kind(types.alternative(matched, index)) === kind) return true;
    }
    return false;
}

function decision(builder: BodyBuilder, node: NodeId): Action {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing selected constant input");
    return action;
}

const scalarBytes: uint32 = 16;
const frameBytes: uint32 = 16 + 3 * scalarBytes;
const scratchBytes: uint32 = 8 * scalarBytes;

function at(syntax: Syntax, node: NodeId, request: ChargeSite | null): ChargeSite {
    const span = syntax.span(node);
    return new ChargeSite(span.key(), span, "constant", request);
}

class Frame {
    readonly site: ChargeSite;
    readonly node: NodeId;
    readonly action: Action;
    readonly enabled: boolean;
    readonly staticInput: boolean;
    readonly active: uint32;
    readonly environment: Activation | null;
    readonly invocation: Activation | null;
    running = false;
    next: uint32;
    first: Fact | null = null;
    last: Fact | null = null;

    constructor(node: NodeId, action: Action, enabled: boolean, site: ChargeSite, staticInput: boolean,
        active: uint32, environment: Activation | null) {
        this.active = active;
        this.environment = environment;
        this.invocation = action.kind === "SourceCall" || action.kind === "MethodCall" ? new Activation() : null;
        this.site = site;
        this.node = node;
        this.action = action;
        this.enabled = enabled;
        this.staticInput = staticInput;
        this.next = this.invocation !== null || action.kind === "TypeTest" || action.kind === "InitializeLocal"
            || action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceParameter"
            || action.kind === "Comptime" || action.kind === "Convert" || action.kind === "ExplicitCopy"
            || action.kind === "CheckOverflow" ? 1 : 0;
    }

    request(): ChargeSite | null {
        return this.invocation !== null || this.action.kind === "ConstantRead" || this.action.kind === "LocalRead" || this.action.kind === "LocalCopy"
            ? this.site : this.site.request();
    }

    input(this: mut<Frame>, syntax: Syntax, builder: BodyBuilder, required: boolean, initializers: boolean): NodeId | null {
        if ((this.invocation !== null || this.action.kind === "TypeTest") && this.next === 1) this.next = syntax.firstArgument(this.node);
        if (this.action.kind === "DeclareLocal") return null;
        if (this.action.kind === "BindLocal" && this.next === 0) this.next = syntax.childCount(this.node) - 1;
        if (this.action.kind === "Comptime" && (!required || this.action.ready() !== null)) return null;
        if (this.action.kind === "ConstantRead") {
            const definition = this.action.definition;
            return required && initializers && this.next === 0 && builder.action(definition) === null ? syntax.constantValue(definition) : null;
        }
        if (this.action.kind === "LocalRead" || this.action.kind === "LocalCopy") {
            if (this.environment !== null) return null;
            const local = this.action.local;
            return this.next === 0 ? syntax.child(local, syntax.childCount(local) - 1) : null;
        }
        return this.next < syntax.childCount(this.node) ? syntax.child(this.node, this.next) : null;
    }

    take(this: mut<Frame>, value: Fact | null): void {
        if (this.invocation !== null) {
            if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved function input");
            if (this.running) this.invocation.receive(value);
            else if (value !== null) this.invocation.argument(value);
            else throw new Error("Missing selected argument");
            return;
        }
        if (this.next === 1) this.first = value;
        if (value !== null) this.last = value;
    }

    executeNext(): boolean {
        if (!this.enabled || this.first === "Fault") return false;
        if (this.next === 0) return true;
        switch (this.action.kind) {
            case "AndThen": return this.first === true;
            case "OrElse": return this.first === false;
            case "Coalesce": return this.first === "Absence";
            case "Conditional": return this.first === (this.next === 1);
            default: return true;
        }
    }

    complete(syntax: Syntax, builder: BodyBuilder, types: Types, codec: mut<FloatCodec>, reports: mut<Reports>): Fact | NumericFault | null {
        const action = this.action;
        if (!this.enabled) return null;
        const left = this.first;
        const right = this.last;
        if (left === "Dynamic" || right === "Dynamic") throw new Error("Dynamic subexpression in constant");
        if (left === "Fault" || right === "Fault") return "Fault";
        switch (action.kind) {
            case "TypeTest":
                if (right === null) throw new Error("Missing type test operand");
                return matches(types, action.partition.matched, right, this.site, reports);
            case "MethodCall":
            case "SourceCall": return this.invocation?.output() ?? null;
            case "Discard": return null;
            case "BindLocal":
            case "DeclareLocal":
            case "InitializeLocal":
            case "ConditionalLocalWrite":
            case "ReplaceLocal": {
                if (this.environment === null) throw new Error("Missing local activation");
                this.environment.bind(action.local, right);
                return null;
            }
            case "ReplaceParameter":
                if (this.environment === null || right === null) throw new Error("Missing replacement");
                this.environment.replace(action.parameter, right);
                return null;
            case "ParameterPlace":
            case "ParameterCopy":
            case "ParameterRead": {
                if (this.environment === null) throw new Error("Missing parameter activation");
                return this.environment.parameter(action.parameter);
            }
            case "Comptime": return action.ready() ?? right ?? "Dynamic";
            case "Numeric": return result(types, action, action.bits);
            case "ConstantRead": {
                if (right !== null) return right;
                const constant = builder.action(action.definition);
                return constant?.kind === "ModuleConstant" ? constant.value : "Dynamic";
            }
            case "True": return true;
            case "False": return false;
            case "String": return new ConstantText(syntax.stringValue(this.node));
            case "Absence": return "Absence";
            case "LocalRead":
            case "LocalPlace":
            case "LocalCopy": return this.environment === null ? right : this.environment.local(action.local);
            case "Group":
            case "LiteralSign":
            case "ExplicitCopy":
            case "CheckOverflow":
            case "Conditional":
            case "Coalesce":
            case "AndThen":
            case "OrElse": return right;
            case "Not": return left === false;
            case "Equal":
            case "NotEqual": {
                if (left === null || right === null) throw new Error("Missing equality operand");
                const operand = decision(builder, syntax.child(this.node, 0));
                const same = equal(types, operand, left, right, codec);
                return action.kind === "Equal" ? same : !same;
            }
            case "Convert": {
                const source = decision(builder, syntax.child(this.node, 1));
                const domain = numeric(types.kind(source.type));
                if (domain === null || right === null) throw new Error("Missing numeric source");
                return result(types, action, convert(number(right), domain, action.target.scalar.domain, action.policy, codec));
            }
            case "Compound":
            case "Arithmetic": {
                if (left === null || right === null) throw new Error("Missing arithmetic operand");
                const second = this.next === 2 ? number(right) : null;
                const value = result(types, action, calculate(action.operator, action.domain, action.policy, number(left), second, codec));
                if (action.kind !== "Compound" || value === "Overflow" || value === "ZeroDivisor"
                    || value === "ShiftRange" || value === "ConversionRange") return value;
                const place = decision(builder, syntax.ungroup(syntax.child(this.node, 0)));
                if (this.environment === null) throw new Error("Missing update activation");
                if (place.kind === "ParameterPlace") this.environment.replace(place.parameter, value);
                else if (place.kind === "LocalPlace") this.environment.bind(place.local, value);
                else throw new Error("Missing update destination");
                return null;
            }
            default: throw new Error("Nonconstant operation");
        }
    }
}

function eligible(syntax: Syntax, types: Types, action: Action, required: boolean, executing: boolean): boolean {
    if (action.kind === "TypeTest") return !types.open(action.target.pattern) && !types.open(action.partition.matched);
    if (action.kind === "SourceCall" || action.kind === "MethodCall") {
        return required && (action.kind === "SourceCall" || action.target.access === "Static")
            && !syntax.isTemplate(action.target.declaration.index());
    }
    if (executing) {
        switch (action.kind) {
            case "Discard":
            case "BindLocal":
            case "DeclareLocal":
            case "InitializeLocal":
            case "ConditionalLocalWrite":
            case "ReplaceLocal":
            case "Compound":
            case "ReplaceParameter":
            case "ParameterPlace":
            case "ParameterRead":
            case "ParameterCopy":
            case "LocalPlace":
            case "LocalRead":
            case "LocalCopy": return true;
        }
    }
    switch (action.kind) {
        case "LocalRead":
        case "LocalCopy": {
            if (syntax.kind(action.local) !== "Const") return false;
            const kind = types.kind(action.storage);
            return numeric(kind) !== null || kind === "String" || kind === "Boolean" || kind === "Absence";
        }
        case "Comptime":
        case "ConstantRead":
        case "Numeric":
        case "True":
        case "False":
        case "String":
        case "Absence":
        case "Group":
        case "LiteralSign":
        case "ExplicitCopy":
        case "CheckOverflow":
        case "Conditional":
        case "Coalesce":
        case "AndThen":
        case "OrElse":
        case "Not":
        case "Equal":
        case "NotEqual":
        case "Convert":
        case "Arithmetic": return true;
        default: return false;
    }
}

function failure(syntax: Syntax, request: NodeId, site: NodeId, stack: List<Frame>,
    cause: "CONST02" | "CONST03" | "CONST04", reports: mut<Reports>, fault: NumericFault | null = null): null {
    const trail = new List<Span>();
    const primary = syntax.span(request);
    if (!reports.admitWork("constant", stack.count(), primary)) return null;
    let first: Span | null = null;
    for (let position: uint32 = 0; position < stack.count(); position += 1) {
        const frame = stack.at(position);
        if ((frame.action.kind !== "ConstantRead" && frame.invocation === null) || frame.node.index() === site.index()) continue;
        if (first === null) first = syntax.span(frame.node);
        else trail.append(syntax.span(frame.node));
    }
    if (first !== null) trail.append(syntax.span(site));
    reports.report(Finding.constant(cause, primary, first ?? syntax.span(site), trail, fault));
    return null;
}

const answer: uint32 = 0;
const eligibleOnly: uint32 = 1;
const requester: uint32 = 2;
const attempted: uint32 = 3;

export class ScalarFacts {
    private index = new PairIndex();
    private values = new List<Fact>();
    private codec = new FloatCodec();
    private readonly initializers: boolean;
    private readonly suspended = new List<List<Frame>>();

    constructor(phase: "Initializers" | "Body") {
        this.initializers = phase === "Initializers";
    }

    private remember(this: mut<ScalarFacts>, node: NodeId, fact: Fact | null): void {
        if (fact === null) {
            this.index.insert(node.index(), eligibleOnly, 0);
            return;
        }
        if (this.index.insert(node.index(), answer, this.values.count()) === null) this.values.append(fact);
    }

    private dynamic(this: mut<ScalarFacts>, stack: mut<List<Frame>>): Fact {
        while (stack.count() > 1) {
            const input = stack.pop();
            const consumer = stack.at(stack.count() - 1).action;
            if (consumer.kind === "LocalRead" || consumer.kind === "LocalCopy") this.remember(input.node, "Dynamic");
        }
        return "Dynamic";
    }

    private resuming(root: NodeId): boolean {
        const count = this.suspended.count();
        return count !== 0 && this.suspended.at(count - 1).at(0).node.index() === root.index();
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, root: NodeId,
        reports: mut<Reports>, request: NodeId | null, site: ChargeSite, truth = false): Fact | null {
        if (this.resuming(root)) {
            const saved = this.suspended.pop();
            reports.resumeEvaluation(saved.at(saved.count() - 1).active);
            return this.execute(syntax, builder, types, saved, reports, request, truth);
        }
        const stack = new List<Frame>();
        const initial = decision(builder, root);
        if (request !== null) {
            this.index.insert(root.index(), requester, request.index());
            if (initial.kind === "Comptime") this.index.insert(root.index(), attempted, request.index());
        }
        if (!eligible(syntax, types, initial, request !== null, false)) return request === null ? "Dynamic" : failure(syntax, request, root, stack, "CONST03", reports);

        if (!reports.admitEvaluation(site, 0, true, frameBytes)) return null;
        stack.append(new Frame(root, initial, true, site, false, 1, null));
        return this.execute(syntax, builder, types, stack, reports, request, truth);
    }

    private execute(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, stack: mut<List<Frame>>,
        reports: mut<Reports>, request: NodeId | null, truth: boolean): Fact | null {
        while (stack.count() !== 0) {
            const frame = stack.at(stack.count() - 1);
            let child = frame.input(syntax, builder, request !== null, this.initializers);
            if (frame.action.kind === "SourceCall" || frame.action.kind === "MethodCall") {
                if (request === null || frame.invocation === null) throw new Error("Unexpected runtime call");
                if (child !== null) {
                    const slot = frame.next - syntax.firstArgument(frame.node);
                    if (types.parameterAccess(frame.action.target.type, slot) === "MutArgument") {
                        const input = at(syntax, child, frame.site);
                        if (!reports.admitOperation(input) || !reports.admitEvaluation(input, frame.active, true, scalarBytes)) return null;
                        if (frame.environment === null || !frame.invocation.borrow(frame.environment, builder, syntax.ungroup(child))) {
                            return failure(syntax, request, child, stack, "CONST03", reports);
                        }
                        frame.next += 1;
                        continue;
                    }
                    if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                } else {
                    const target = frame.action.target.declaration;
                    const body = builder.checkedBody(target);
                    if (body === null) {
                        builder.preparation.need(syntax, target, frame.node, reports);
                        if (this.initializers && builder.preparation.pending()) {
                            reports.suspendEvaluation(frame.active);
                            this.suspended.append(stack);
                        }
                        return null;
                    }
                    frame.running = true;
                    child = frame.invocation.next(syntax, builder, body.body(), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                }
            }
            if (child !== null) {
                const input = at(syntax, child, frame.request());
                if (!reports.admitOperation(input)) return null;
                const enabled = frame.executeNext();
                if (!frame.running) frame.next += 1;
                const environment = frame.running ? frame.invocation : frame.action.kind === "ConstantRead" ? null : frame.environment;
                const staticInput = frame.staticInput || (environment === null
                    && (frame.action.kind === "LocalRead" || frame.action.kind === "LocalCopy"));
                if (request !== null && !enabled && !staticInput) continue;
                const slot = environment === null ? this.index.lookup(child.index(), answer) : null;
                if (slot !== null) {
                    const fact = this.values.at(slot);
                    if (request !== null && (fact === "Dynamic" || (enabled && fact === "Fault"))) {
                        return failure(syntax, request, child, stack, "CONST03", reports);
                    }
                    if (fact === "Dynamic") return this.dynamic(stack);
                    frame.take(enabled ? fact : null);
                    continue;
                }
                if (!enabled && this.index.lookup(child.index(), eligibleOnly) !== null) continue;
                if (request !== null && frame.action.kind === "ConstantRead") {
                    const pending = this.index.insert(child.index(), requester, request.index());
                    if (pending !== null) {
                        if (pending === request.index()) return failure(syntax, request, frame.node, stack, "CONST02", reports);
                        if (builder.preparation.active(frame.action.declaration)) {
                            builder.preparation.need(syntax, frame.action.declaration, frame.node, reports);
                        }
                        return null;
                    }
                    builder.preparation.follow(frame.action.declaration);
                }
                const action = decision(builder, child);
                if (request !== null && action.kind === "Comptime" && action.ready() === null) {
                    if (this.index.insert(child.index(), attempted, request.index()) !== null) return null;
                }
                if (!eligible(syntax, types, action, request !== null && !staticInput, environment !== null)) {
                    return request === null ? this.dynamic(stack) : failure(syntax, request, child, stack, "CONST03", reports);
                }
                const active = frame.active + (frame.invocation?.depth() ?? 0);
                if (!reports.admitEvaluation(input, active, enabled, frameBytes)) return null;
                stack.append(new Frame(child, action, enabled, input, staticInput, active + 1, environment));
                continue;
            }
            if (frame.enabled && frame.action.kind === "ConstantRead" && !this.initializers
                && builder.preparation.current() !== null && builder.action(frame.action.definition) === null) {
                if (truth && builder.preparation.active(frame.action.declaration)) return "Dynamic";
                builder.preparation.need(syntax, frame.action.declaration, frame.node, reports);
                return null;
            }
            if ((frame.action.kind === "BindLocal" || frame.action.kind === "DeclareLocal")
                && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            if (frame.enabled && (frame.action.kind === "Convert" || frame.action.kind === "Arithmetic" || frame.action.kind === "Compound")
                && frame.first !== "Fault" && frame.last !== "Fault" && !reports.admitEvaluationBytes(frame.site, scratchBytes)) return null;
            let value = frame.complete(syntax, builder, types, this.codec, reports);
            if (reports.stopped()) return null;
            if (value === "ShiftRange" || value === "Overflow" || value === "ZeroDivisor" || value === "ConversionRange") {
                if (request !== null) {
                    if (frame.staticInput) return failure(syntax, request, frame.node, stack, "CONST03", reports);
                    if (value === "ShiftRange" && frame.environment === null) {
                        if (frame.last === null) throw new Error("Missing selected shift count");
                        this.remember(syntax.child(frame.node, 1), frame.last);
                        return null;
                    }
                    return failure(syntax, request, frame.node, stack, "CONST04", reports, value);
                }
                value = "Fault";
            }
            if (value === null && frame.enabled && frame.environment === null && request !== null) {
                return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (value === "Dynamic" && request !== null && frame.action.kind === "ConstantRead") return null;
            if (value === "Dynamic") return request === null ? this.dynamic(stack)
                : failure(syntax, request, frame.node, stack, "CONST03", reports);
            if (frame.action.kind === "Comptime" && frame.action.ready() === null && value !== null) {
                if (value === "Fault") throw new Error("Fault cannot be materialized");
                if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                frame.action.resolve(value);
            }
            stack.pop();
            if (stack.count() === 0) return value;
            const parent = stack.at(stack.count() - 1);
            if (parent.action.kind === "ConstantRead") builder.preparation.answered(parent.action.declaration);
            if (parent.action.kind === "ConstantRead" || parent.action.kind === "LocalRead" || parent.action.kind === "LocalCopy") this.remember(frame.node, value);
            parent.take(value);
        }
        throw new Error("Empty scalar request");
    }

    unavailable(this: mut<ScalarFacts>, node: NodeId): void {
        this.index.insert(node.index(), requester, node.index());
    }

    request(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>): boolean {
        const site = at(syntax, node, at(syntax, syntax.child(node, 0), null));
        if (!reports.admitOperation(site)) return false;
        const action = builder.action(node);
        if (action?.kind !== "Comptime") throw new Error("Expected explicit request");
        if (action.ready() !== null) return true;
        if (this.index.lookup(node.index(), attempted) !== null && !this.resuming(node)) return false;
        return this.read(syntax, builder, types, node, reports, node, site) !== null;
    }

    require(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, definition: NodeId,
        reports: mut<Reports>): Scalar | null {
        const node = syntax.constantValue(definition);
        const request = syntax.definitionName(definition);
        const site = at(syntax, node, at(syntax, request, null));
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior === null && this.index.lookup(node.index(), requester) !== null && !this.resuming(node)) return null;
        const value = prior === null ? this.read(syntax, builder, types, node, reports, request, site)
            : this.values.at(prior);
        if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved mandatory value");
        if (value === null || !reports.admitEvaluationBytes(site, scalarBytes)) return null;
        return value;
    }

    query(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>, purpose: "Truth" | "Operand"): Fact | null {
        const site = at(syntax, node, null);
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior !== null) return this.values.at(prior);
        const value = this.read(syntax, builder, types, node, reports, null, site, purpose === "Truth");
        if (value === null) {
            if (!reports.stopped() && !builder.preparation.pending() && !reports.hasErrors()) throw new Error("Unresolved constant");
            return null;
        }
        this.remember(node, value);
        return value;
    }
}
