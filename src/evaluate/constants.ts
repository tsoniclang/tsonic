import { Application } from "../check/preparation.js";
import type { Instance } from "../check/instances.js";
import type { BodyBuilder } from "../check/contexts.js";
import { selectedSignature } from "../check/operations.js";
import type { NodeId } from "../model/ids.js";
import { ChargeSite } from "../model/limits.js";
import type { Span } from "../model/span.js";
import { type EvaluationFault, Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { FloatCodec } from "../platform/ieee.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { type ConstantValue, FailureOrigin, isConstant, LanguageError } from "../types/value.js";
import { createArray } from "./collections.js";
import { captured, Functions } from "./functions.js";
import { at, decision, eligible, type Fact, Frame, frameBytes, scalarBytes, scratchBytes } from "./frame.js";
import { Layouts, transfer } from "./storage.js";

function inducing(syntax: Syntax, frame: Frame, site: NodeId): Span | null {
    if ((frame.action.kind !== "ConstantRead" && frame.invocation === null) || frame.node.index() === site.index()) return null;
    return syntax.span(frame.node);
}

function executionTrail(syntax: Syntax, stack: List<Frame>, site: NodeId, reports: mut<Reports>): List<Span> | null {
    if (!reports.admitWork("constant", stack.count(), syntax.span(site))) return null;
    const execution = new List<Span>();
    for (let index: uint32 = 0; index < stack.count(); index += 1) {
        const span = inducing(syntax, stack.at(index), site);
        if (span !== null) execution.append(span);
    }
    return execution;
}

function origin(syntax: Syntax, primary: Span, site: NodeId, stack: List<Frame>, reports: mut<Reports>): FailureOrigin | null {
    if (!reports.admitWork("constant", stack.count(), primary)) return null;
    const trail = new List<Span>();
    let first: Span | null = null;
    for (let position: uint32 = 0; position < stack.count(); position += 1) {
        const span = inducing(syntax, stack.at(position), site);
        if (span === null) continue;
        if (first === null) first = span;
        else trail.append(span);
    }
    if (first !== null) trail.append(syntax.span(site));
    const instance = stack.count() === 0 ? null : stack.at(0).instance;
    if (instance !== null) trail.append(instance.site);
    return new FailureOrigin(first ?? syntax.span(site), trail);
}

function failure(syntax: Syntax, request: NodeId, site: NodeId, stack: List<Frame>,
    cause: "CONST02" | "CONST03", reports: mut<Reports>): null {
    const primary = syntax.span(request);
    const trace = origin(syntax, primary, site, stack, reports);
    if (trace !== null) reports.report(Finding.constant(cause, primary, trace.first, trace.trail));
    return null;
}

function propagate(syntax: Syntax, types: Types, request: NodeId, site: NodeId, stack: mut<List<Frame>>,
    problem: LanguageError | EvaluationFault, reports: mut<Reports>): boolean {
    const primary = syntax.span(request);
    const previous = typeof problem === "string" ? null : problem.origin;
    const trace = previous ?? origin(syntax, primary, site, stack, reports);
    if (trace === null) return false;
    while (stack.count() !== 0) {
        const frame = stack.at(stack.count() - 1);
        if (frame.action.kind === "Comptime" || frame.action.kind === "ConstantRead") break;
        if (frame.running && frame.invocation !== null && frame.invocation.protected()) {
            if (previous === null && !reports.admitEvaluationBytes(frame.site, 48 + trace.trail.count() * 16)) return false;
            const error = typeof problem === "string" ? new LanguageError(types.errorType(), problem, null) : problem;
            error.origin = trace;
            frame.invocation.raise(error);
            return true;
        }
        stack.pop();
    }
    const reason = typeof problem === "string" ? problem : problem.reason;
    reports.report(Finding.constant("CONST04", primary, trace.first, trace.trail, reason));
    return false;
}

const answer: uint32 = 0;
const eligibleOnly: uint32 = 1;
const requester: uint32 = 2;
const attempted: uint32 = 3;
const deferred: uint32 = 4;

class Demand {
    readonly source: NodeId;
    readonly headers: Headers;

    constructor(source: NodeId, headers: Headers) {
        this.source = source;
        this.headers = headers;
    }
}

export class ScalarFacts {
    private functions: Functions | null = null;
    private pendingTest = false;
    private layouts: Layouts | null = null;
    private index = new PairIndex();
    private values = new List<Fact>();
    private codec = new FloatCodec();
    private readonly initializers: boolean;
    private readonly suspended = new List<List<Frame>>();

    private readonly owner: Instance | null;

    constructor(phase: "Initializers" | "Body", owner: Instance | null = null) {
        this.owner = owner;
        this.initializers = phase === "Initializers";
    }

    specialization(): Span | null { return this.owner?.site ?? null; }

    beginTest(this: mut<ScalarFacts>): void { this.pendingTest = false; }
    pendingTruth(): boolean { return this.pendingTest; }

    private remember(this: mut<ScalarFacts>, node: NodeId, fact: Fact | null): void {
        if (fact === null) {
            this.index.insert(node.index(), eligibleOnly, 0);
            return;
        }
        if (this.index.insert(node.index(), answer, this.values.count()) === null) this.values.append(fact);
    }

    private dynamic(this: mut<ScalarFacts>, stack: mut<List<Frame>>, trial: boolean, pending: boolean = false): Fact {
        while (stack.count() > 1) {
            const input = stack.pop();
            const consumer = stack.at(stack.count() - 1).action;
            if (trial && input.action.kind === "Comptime") pending = true;
            if (consumer.kind === "LocalRead" || consumer.kind === "LocalCopy") {
                this.remember(input.node, "Dynamic");
                if (pending) this.index.insert(input.node.index(), deferred, 0);
            }
        }
        const root = stack.at(0);
        if (trial && (pending || root.action.kind === "Comptime")) {
            this.pendingTest = true;
            this.index.insert(root.node.index(), deferred, 0);
        }
        return "Dynamic";
    }

    private resuming(root: NodeId): boolean {
        const count = this.suspended.count();
        return count !== 0 && this.suspended.at(count - 1).at(0).node.index() === root.index();
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, root: NodeId,
        reports: mut<Reports>, demand: Demand | null, site: ChargeSite, truth = false): Fact | null {
        if (this.resuming(root)) {
            const saved = this.suspended.pop();
            reports.resumeEvaluation(saved.at(saved.count() - 1).active);
            return this.execute(syntax, builder, types, saved, reports, demand, truth);
        }
        const stack = new List<Frame>();
        const initial = decision(builder, root);
        const request = demand?.source ?? null;
        if (request !== null) {
            this.index.insert(root.index(), requester, request.index());
            if (initial.kind === "Comptime") this.index.insert(root.index(), attempted, request.index());
        }
        if (!eligible(syntax, types, initial, request !== null, false, this.owner)) return request === null ? "Dynamic" : failure(syntax, request, root, stack, "CONST03", reports);

        if (!reports.admitEvaluation(site, 0, true, frameBytes)) return null;
        stack.append(new Frame(root, initial, true, site, false, 1, null, this.owner));
        return this.execute(syntax, builder, types, stack, reports, demand, truth);
    }

    private suspend(this: mut<ScalarFacts>, builder: BodyBuilder, stack: List<Frame>, active: uint32,
        reports: mut<Reports>): null {
        if ((this.initializers || this.owner !== null) && builder.preparation.pending()) {
            reports.suspendEvaluation(active);
            this.suspended.append(stack);
        }
        return null;
    }

    private execute(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, stack: mut<List<Frame>>,
        reports: mut<Reports>, demand: Demand | null, truth: boolean): Fact | null {
        const request = demand?.source ?? null;
        while (stack.count() !== 0) {
            const frame = stack.at(stack.count() - 1);
            let child = frame.input(syntax, builder, request !== null, this.initializers);
            let owningArgument = false;
            if (frame.action.kind === "FixedArrayZero" || frame.action.kind === "FixedArrayElements") {
                if (frame.first === null) {
                    const type = frame.instance === null ? frame.action.type : frame.instance.type(types, frame.action.type);
                    frame.first = createArray(types, type, frame.action.kind === "FixedArrayZero", frame.site, reports);
                    if (frame.first === null) return null;
                }
                if (child !== null && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            }
            const action = frame.action;
            if (action.kind === "FunctionValue" || action.kind === "Closure") {
                if (request === null) throw new Error("Unexpected callable during scalar inquiry");
                this.functions ??= new Functions();
                frame.first = this.functions.create(syntax, builder, types, frame, reports);
                if (frame.first === null) return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (action.kind === "Construct" && frame.first === null) {
                if (demand === null) throw new Error("Construction outside required evaluation");
                const type = frame.instance === null ? action.type : frame.instance.type(types, action.type);
                this.layouts ??= new Layouts();
                frame.first = this.layouts.create(syntax, demand.headers, type, frame.site, reports);
                if (frame.first === null) return null;
                if (frame.invocation !== null) frame.invocation.installReceiver(frame.first);
            }
            if (frame.invocation !== null) {
                const signature = selectedSignature(action);
                if (request === null || signature === null) throw new Error("Unexpected runtime call");
                frame.invocation.loan = types.resultBinding(signature).access !== "Value";
                if (child !== null) {
                    const first = syntax.firstArgument(frame.node);
                    const passing = frame.next < first ? null : types.parameterAccess(signature, frame.next - first);
                    owningArgument = passing === "OwnedArgument"
                        || (passing === null && action.kind === "MethodCall" && action.target.access === "Owned");
                    if (passing === "MutArgument") {
                        const actual = syntax.ungroup(child);
                        const place = decision(builder, actual);
                        if (frame.environment !== null && frame.environment.captures === null
                            && (place.kind === "LocalRead" || place.kind === "ParameterRead"
                            || place.kind === "Receiver")) {
                            const input = at(syntax, child, frame.site);
                            if (!reports.admitOperation(input) || !reports.admitEvaluation(input, frame.active, true, scalarBytes)) return null;
                            frame.invocation.argument(frame.environment.address(place));
                            frame.next += 1;
                            continue;
                        }
                        frame.borrowing = "Mut";
                    } else if (passing === "ReadArgument" && frame.invocation.loan) frame.borrowing = "Read";
                    else if (passing === null && action.kind === "MethodCall" && action.target.access !== "Owned"
                        && (action.target.access === "Mut" || frame.invocation.loan)) frame.borrowing = "Read";
                    if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                } else if (frame.indirect !== null && syntax.kind(frame.indirect.site) === "Arrow") {
                    const arrow = frame.indirect.site;
                    if (!frame.running) {
                        if (this.functions === null) throw new Error("Missing arrow environment");
                        const closure = this.functions.environment(frame.indirect.environment);
                        const creator = frame.indirect.creator;
                        frame.invocation.instance = creator === null ? null : builder.instances.request(creator - 1);
                        if (!frame.invocation.enterArrow(syntax, arrow, closure, frame.site, reports)) return null;
                        frame.running = true;
                    }
                    child = frame.invocation.next(syntax, builder, syntax.arrowBody(arrow), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                } else {
                    const linked = builder.instances.target(frame.instance, frame.node);
                    const indirect = frame.indirect === null ? null : decision(builder, frame.indirect.site);
                    const method = action.kind === "MethodCall" ? action.target : null;
                    const call = action.kind === "OperatorCall" || action.kind === "OperatorUpdate" ? action
                        : action.kind === "SourceCall" ? action.target : indirect?.kind === "FunctionValue" ? indirect : method;
                    const target = linked?.declaration ?? (action.kind === "Construct" ? action.initializer?.declaration : call?.declaration);
                    if (target === undefined) throw new Error("Missing call destination");
                    const body = builder.checkedBody(target);
                    if (body === null) {
                        builder.preparation.need(syntax, target, frame.node, reports);
                        return this.suspend(builder, stack, frame.active, reports);
                    }
                    if (!frame.running && syntax.isTemplate(target.index())) {
                        const actuals = call?.actuals ?? null;
                        const receiver = action.kind === "Construct" ? action.type : method === null || method.access === "Static"
                            ? null : decision(builder, method.base).type;
                        if (!reports.admitWork("specialization", (actuals?.count() ?? 0) + 1, syntax.span(frame.node))) return null;
                        let instance: Instance | null;
                        if (linked !== null) instance = linked.instance;
                        else {
                            if (frame.instance !== null) throw new Error("Missing closed call destination");
                            const key = types.sequence(actuals, receiver);
                            instance = key === null ? null : builder.instances.find(target, key);
                        }
                        if (instance === null || instance.phase() === "Cold") {
                            builder.preparation.requireApplication(new Application(target, receiver, actuals, signature, frame.node, instance));
                            return this.suspend(builder, stack, frame.active, reports);
                        }
                        if (instance.phase() === "Checking") return failure(syntax, request, frame.node, stack, "CONST02", reports);
                        if (instance.phase() === "Failed") return null;
                        frame.invocation.instance = instance;
                    }
                    frame.running = true;
                    child = frame.invocation.next(syntax, builder, body.body(), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                }
                if (child === null) {
                    const escaped = frame.invocation.failure();
                    if (escaped !== null) {
                        if (!propagate(syntax, types, request, frame.node, stack, escaped, reports)) return null;
                        continue;
                    }
                }
            }
            if (child !== null) {
                if (frame.action.kind === "ConstantRead" && frame.executeNext() && !builder.preparation.typed(frame.action.declaration)) {
                    const target = frame.action.declaration;
                    const trail = builder.preparation.typing(target) ? executionTrail(syntax, stack, frame.node, reports) : null;
                    if (reports.stopped()) return null;
                    builder.preparation.needType(syntax, target, frame.node, reports, trail);
                    return this.suspend(builder, stack, frame.active, reports);
                }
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
                    if (fact === "Dynamic") return this.dynamic(stack, builder.preparation.trial(),
                        this.index.lookup(child.index(), deferred) !== null);
                    frame.take(enabled ? fact : null);
                    continue;
                }
                if (!enabled && this.index.lookup(child.index(), eligibleOnly) !== null) continue;
                if (request !== null && frame.action.kind === "ConstantRead") {
                    const pending = this.index.insert(child.index(), requester, request.index());
                    if (pending !== null) {
                        if (pending === request.index()) return failure(syntax, request, frame.node, stack, "CONST02", reports);
                        if (builder.preparation.active(frame.action.declaration)) {
                            const execution = executionTrail(syntax, stack, frame.node, reports);
                            if (execution === null) return null;
                            builder.preparation.need(syntax, frame.action.declaration, frame.node, reports, execution);
                        }
                        return null;
                    }
                    builder.preparation.follow(frame.action.declaration);
                }
                const action = decision(builder, child);
                const instance = environment === null ? this.owner : environment.instance;
                if (request !== null && action.kind === "Comptime" && action.ready(instance?.ordinal ?? 0) === null) {
                    if (this.index.insert(child.index(), attempted, request.index()) !== null) return null;
                }
                if (!eligible(syntax, types, action, request !== null && !staticInput, environment !== null, instance)) {
                    return request === null ? this.dynamic(stack, builder.preparation.trial()) : failure(syntax, request, child, stack, "CONST03", reports);
                }
                const active = frame.active + (frame.invocation?.depth() ?? 0);
                if (!reports.admitEvaluation(input, active, enabled, frameBytes)) return null;
                const next = new Frame(child, action, enabled, input, staticInput, active + 1, environment, instance);
                next.demand = owningArgument ? "Owned" : frame.delivery();
                stack.append(next);
                if (environment !== null && environment.captures !== null && !captured(syntax, stack, next, reports)) return null;
                continue;
            }
            if (frame.enabled && frame.action.kind === "ConstantRead" && !this.initializers
                && builder.preparation.current() !== null && builder.action(frame.action.definition) === null) {
                if (truth && builder.preparation.active(frame.action.declaration)) return "Dynamic";
                builder.preparation.need(syntax, frame.action.declaration, frame.node, reports);
                return this.suspend(builder, stack, frame.active, reports);
            }
            if ((frame.action.kind === "BindLocal" || frame.action.kind === "DeclareLocal")
                && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            if (frame.enabled && (frame.action.kind === "Convert" || frame.action.kind === "Arithmetic" || frame.action.kind === "Compound")
                && frame.first !== "Fault" && frame.last !== "Fault" && !reports.admitEvaluationBytes(frame.site, scratchBytes)) return null;
            let value = frame.complete(syntax, builder, types, this.codec, reports);
            if (reports.stopped()) return null;
            if (value === "Dynamic" && frame.action.kind === "ConstantRead" && this.initializers) {
                const initializer = syntax.constantValue(frame.action.definition);
                const slot = this.index.lookup(initializer.index(), answer);
                if (slot !== null) value = this.values.at(slot);
            }
            if (value === "ShiftRange" || value === "Overflow" || value === "ZeroDivisor" || value === "ConversionRange" || value === "Bounds") {
                if (request !== null) {
                    if (frame.staticInput) return failure(syntax, request, frame.node, stack, "CONST03", reports);
                    if ((value === "ShiftRange" || value === "Bounds") && frame.environment === null
                        && (this.initializers || this.owner !== null)) {
                        const input = syntax.child(frame.node, 1);
                        reports.suspendEvaluation(frame.active);
                        const fact = this.query(syntax, builder, types, input, reports, "Operand");
                        reports.resumeEvaluation(frame.active);
                        if (fact === null || (fact !== "Dynamic" && fact !== "Fault")) return null;
                    }
                    if (!propagate(syntax, types, request, frame.node, stack, value, reports)) return null;
                    continue;
                }
                value = "Fault";
            }
            if (value === null && frame.enabled && frame.environment === null && request !== null) {
                return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (value === "Dynamic" && request !== null && frame.action.kind === "ConstantRead") return null;
            if (value === "Dynamic") return request === null ? this.dynamic(stack, builder.preparation.trial())
                : failure(syntax, request, frame.node, stack, "CONST03", reports);
            if (request !== null && frame.action.kind === "Comptime" && frame.action.ready(frame.instance?.ordinal ?? 0) === null && value !== null) {
                if (value === "Fault") throw new Error("Fault cannot be materialized");
                value = transfer(value, false, frame.site, frame.active, reports);
                if (value === null) {
                    return failure(syntax, request, frame.node, stack, "CONST03", reports);
                }
                if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                frame.action.resolve(frame.instance?.ordinal ?? 0, value);
            }
            if (request !== null && value !== null && value !== "Fault" && frame.copies()) {
                value = transfer(value, true, frame.site, frame.active, reports);
                if (value === null) return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (frame.action.kind === "OperatorUpdate") {
                if (value === null || value === "Fault") throw new Error("Missing operator result");
                value = frame.update(syntax, builder, value);
            }
            if (request !== null && value !== null && value !== "Fault" && frame.action.kind !== "Comptime"
                && (stack.count() === 1 || stack.at(stack.count() - 2).action.kind === "ConstantRead")
                && transfer(value, false, frame.site, frame.active, reports) === null) {
                return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            stack.pop();
            if (stack.count() === 0) return value;
            const parent = stack.at(stack.count() - 1);
            const throwing = parent.invocation?.throwSite() ?? null;
            if (throwing !== null) {
                if (request === null || value === null || value === "Fault" || value === true || value === false
                    || value === "Absence" || value.kind !== "Error") throw new Error("Missing checked throw operand");
                if (!propagate(syntax, types, request, throwing, stack, value, reports)) return null;
                continue;
            }
            if (parent.action.kind === "ConstantRead") builder.preparation.answered(parent.action.declaration);
            if (parent.action.kind === "ConstantRead" || parent.action.kind === "LocalRead" || parent.action.kind === "LocalCopy") this.remember(frame.node, value);
            parent.take(value, frame.cell);
        }
        throw new Error("Empty scalar request");
    }

    unavailable(this: mut<ScalarFacts>, node: NodeId): void {
        this.index.insert(node.index(), requester, node.index());
    }

    request(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, headers: Headers, node: NodeId,
        reports: mut<Reports>): boolean {
        const site = at(syntax, node, at(syntax, syntax.child(node, 0), null));
        if (!reports.admitOperation(site)) return false;
        const action = builder.action(node);
        if (action?.kind !== "Comptime") throw new Error("Expected explicit request");
        if (action.ready(this.owner?.ordinal ?? 0) !== null) return true;
        if (this.index.lookup(node.index(), attempted) !== null && !this.resuming(node)) return false;
        return this.read(syntax, builder, headers.types(), node, reports, new Demand(node, headers), site) !== null;
    }

    require(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, headers: Headers, definition: NodeId,
        reports: mut<Reports>): ConstantValue | null {
        const node = syntax.constantValue(definition);
        const request = syntax.definitionName(definition);
        const site = at(syntax, node, at(syntax, request, null));
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior === null && this.index.lookup(node.index(), requester) !== null && !this.resuming(node)) return null;
        const value = prior === null ? this.read(syntax, builder, headers.types(), node, reports, new Demand(request, headers), site)
            : this.values.at(prior);
        if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved mandatory value");
        if (value === null || !isConstant(value) || !reports.admitEvaluationBytes(site, scalarBytes)) return null;
        return value;
    }

    query(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>, purpose: "Truth" | "Operand"): Fact | null {
        const site = at(syntax, node, null);
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior !== null) {
            if (builder.preparation.trial() && this.index.lookup(node.index(), deferred) !== null) this.pendingTest = true;
            return this.values.at(prior);
        }
        const value = this.read(syntax, builder, types, node, reports, null, site, purpose === "Truth");
        if (value === null) {
            if (!reports.stopped() && !builder.preparation.pending() && !reports.hasErrors()) throw new Error("Unresolved constant");
            return null;
        }
        this.remember(node, value);
        return value;
    }
}
