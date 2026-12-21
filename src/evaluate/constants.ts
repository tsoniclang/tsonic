import { linkInterface } from "../check/specialize.js";
import { Application } from "../check/preparation.js";
import type { BodyBuilder } from "../check/contexts.js";
import { type BranchOutcome, selectedSignature } from "../check/operations.js";
import type { InstanceId, NodeId } from "../model/ids.js";
import { EvaluationSite, type EvaluationTrail } from "../model/limits.js";
import type { Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { createFloatCodec, type FloatCodec } from "../platform/ieee.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { aggregate, type ConstantNumber, type ConstantValue, constantValue, InterfaceValue, Location } from "../types/value.js";
import { createArray } from "./collections.js";
import { captured, executionTrail, failure, propagate, propagateFault } from "./continuations.js";
import { Functions } from "./functions.js";
import {
    bindingInput, decision, Delivery, eligible, type Fact, Frame, frameBytes, type InputMode, mutableInput,
    ownerInput, readInput, scalarBytes, scratchBytes, Temporary, temporaryCount, valueInput
} from "./frame.js";
import { drain, leave, release, type Step } from "./release.js";
import { Layouts, transfer } from "./storage.js";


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

class Operand implements ImplicitlyCopyable {
    readonly value: ConstantNumber | boolean | null;

    constructor(value: ConstantNumber | boolean | null) {
        this.value = value;
    }

    number(): ConstantNumber | null {
        if (this.value === true || this.value === false) throw new Error("Expected numeric operand");
        return this.value;
    }
}

const unknownOperand = new Operand(null);
const trueOperand = new Operand(true);
const falseOperand = new Operand(false);

function operandOf(fact: Fact): Operand {
    if (fact === true) return trueOperand;
    if (fact === false) return falseOperand;
    if (fact === "Dynamic" || fact === "Fault" || fact === "Absence" || fact.kind !== "Number") return unknownOperand;
    return new Operand(fact);
}

class Suspended {
    stack: List<Step>;
    temporaries: List<Temporary> | null;
    trail: EvaluationTrail;

    constructor(stack: owned<List<Step>>, temporaries: owned<List<Temporary> | null>, trail: owned<EvaluationTrail>) {
        this.trail = trail;
        this.stack = stack;
        this.temporaries = temporaries;
    }
}

export class ScalarFacts {
    private functions: Functions | null;
    private pendingTest: boolean;
    private layouts: Layouts | null;
    private index: PairIndex;
    private values: List<Fact>;
    private codec: FloatCodec;
    private readonly initializers: boolean;
    private suspended: List<Suspended>;

    private readonly owner: InstanceId | null;

    constructor(phase: "Initializers" | "Body", owner: InstanceId | null) {
        this.functions = null;
        this.pendingTest = false;
        this.layouts = null;
        this.index = new PairIndex();
        this.values = createList<Fact>();
        this.suspended = createList<Suspended>();
        this.owner = owner;
        this.codec = createFloatCodec();
        this.initializers = phase === "Initializers";
    }


    beginTest(this: mut<ScalarFacts>): void { this.pendingTest = false; }
    pendingTruth(): boolean { return this.pendingTest; }

    private remember(this: mut<ScalarFacts>, node: NodeId, fact: Fact | null): void {
        if (fact === null) {
            this.index.insert(node.index(), eligibleOnly, 0);
            return;
        }
        if (this.index.insert(node.index(), answer, rowCount(this.values)) === null) appendRow(this.values, fact);
    }

    private dynamic(this: mut<ScalarFacts>, stack: mut<List<Step>>, trial: boolean, deferredInput: boolean): Fact {
        let pending = deferredInput;
        while (rowCount(stack) > 1) {
            const input = popRow(stack);
            const parent = rowAt(stack, rowCount(stack) - 1);
            if (parent.kind !== "Expression" || input.kind !== "Expression") throw new Error("Cleanup in ordinary fact query");
            const consumer = parent.action;
            if (trial && input.action.kind === "Comptime") pending = true;
            if (consumer.kind === "LocalRead" || consumer.kind === "LocalCopy") {
                this.remember(input.node, "Dynamic");
                if (pending) this.index.insert(input.node.index(), deferred, 0);
            }
        }
        const root = rowAt(stack, 0);
        if (trial && (pending || (root.kind === "Expression" && root.action.kind === "Comptime"))) {
            this.pendingTest = true;
            this.index.insert(root.node.index(), deferred, 0);
        }
        return "Dynamic";
    }

    private resuming(root: NodeId): boolean {
        const count = rowCount(this.suspended);
        return count !== 0 && rowAt(rowAt(this.suspended, count - 1).stack, 0).node.index() === root.index();
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, root: NodeId,
        reports: mut<Reports>, demand: Demand | null, site: EvaluationSite, truth: boolean): Fact | null {
        if (this.resuming(root)) {
            let saved = popRow(this.suspended);
            reports.resumeEvaluation(rowAt(saved.stack, rowCount(saved.stack) - 1).active, saved.trail);
            return this.execute(syntax, builder, types, saved.stack, saved.temporaries, reports, demand, truth);
        }
        let stack = createList<Step>();
        const initial = decision(builder, root);
        const request = demand === null ? null : demand.source;
        if (request !== null) {
            this.index.insert(root.index(), requester, request.index());
            if (initial.kind === "Comptime") this.index.insert(root.index(), attempted, request.index());
        }
        if (!eligible(syntax, types, initial, request !== null, false, builder.instances, this.owner)) return request === null ? "Dynamic" : failure(syntax, request, root, stack, "CONST03", reports);

        if (!reports.admitEvaluation(site, 0, true, frameBytes)) return null;
        appendRow<Step>(stack, new Frame(root, initial, true, site, false, 1, null, this.owner, valueInput, 0));
        return this.execute(syntax, builder, types, stack, null, reports, demand, truth);
    }

    private suspend(this: mut<ScalarFacts>, builder: BodyBuilder, stack: owned<List<Step>>,
        temporaries: owned<List<Temporary> | null>, reports: mut<Reports>): null {
        if ((this.initializers || this.owner !== null) && builder.preparation.pending()) {
            const trail = reports.suspendEvaluation(rowAt(stack, rowCount(stack) - 1).active);
            appendRow(this.suspended, new Suspended(stack, temporaries, trail));
        }
        return null;
    }

    private execute(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, stack: owned<List<Step>>,
        temporaries: owned<List<Temporary> | null>, reports: mut<Reports>, demand: Demand | null, truth: boolean): Fact | null {
        const request = demand === null ? null : demand.source;
        while (rowCount(stack) !== 0) {
            let frame = editLast(stack);
            if (frame.kind === "Release") {
                if (demand === null) throw new Error("Release in ordinary fact query");
                const child = frame.next(syntax, builder, demand.headers, reports);
                if (reports.stopped() || child === "Failed") return null;
                if (builder.preparation.pending()) return this.suspend(builder, stack, temporaries, reports);
                if (child === "Cycle") return failure(syntax, demand.source, frame.node, stack, "CONST02", reports);
                const call = frame.invocation;
                if (call !== null && call.release !== null) {
                    const task = leave(syntax, this.functions, frame, reports);
                    if (reports.stopped()) return null;
                    if (task !== null) appendRow<Step>(stack, task);
                } else if (child !== null) {
                    if (call === null) throw new Error("Missing release invocation");
                    const site = reports.induced(syntax.span(child), frame.site);
                    if (!reports.admitOperation(site)) return null;
                    const action = decision(builder, child);
                    if (!eligible(syntax, types, action, true, true, builder.instances, call.specialization)) {
                        return failure(syntax, demand.source, child, stack, "CONST03", reports);
                    }
                    const active = frame.active + 1 + call.depth();
                    if (!reports.admitEvaluation(site, active, true, frameBytes)) return null;
                    appendRow<Step>(stack, new Frame(child, action, true, site, false, active + 1, call, call.specialization, valueInput,
                        temporaryCount(temporaries)));
                } else {
                    const error = call === null ? null : call.takeFailure();
                    if (error !== null) {
                        if (!propagate(syntax, types, demand.source, frame.node, stack,
                            temporaryCount(temporaries), error, reports)) return null;
                    } else {
                        const task = frame.descend(syntax, this.functions, reports);
                        if (reports.stopped()) return null;
                        if (task === null) popRow(stack);
                        else appendRow<Step>(stack, task);
                    }
                }
                continue;
            }
            if (frame.pending !== null) {
                if (request === null) throw new Error("Unrequested continuation");
                const pending = frame.pending;
                if (pending.kind === "Error") {
                    if (frame.action.kind === "Construct" && frame.running && frame.first !== null) {
                        const receiver = frame.first;
                        if (receiver === "Fault" || receiver === "Dynamic") throw new Error("Missing construction storage");
                        frame.first = null;
                        const child = release(syntax, this.functions, receiver, frame.node, frame.site, frame.active, reports);
                        if (reports.stopped()) return null;
                        if (child !== null) {
                            appendRow<Step>(stack, child);
                            continue;
                        }
                    }
                    const task = drain(syntax, this.functions, temporaries, frame, reports);
                    if (reports.stopped()) return null;
                    if (task !== null) {
                        appendRow<Step>(stack, task);
                        continue;
                    }
                    const completed = popRow(stack);
                    if (completed.kind !== "Expression" || completed.pending === null || completed.pending.kind !== "Error") {
                        throw new Error("Missing pending failure");
                    }
                    if (!propagate(syntax, types, request, completed.node, stack,
                        temporaryCount(temporaries), completed.pending, reports)) return null;
                    continue;
                }
                frame.pending = null;
                let value = pending.value;
                if (pending.replace) {
                    if (value === null) throw new Error("Missing replacement");
                    value = frame.update(syntax, builder, value);
                }
                const result = this.deliver(syntax, types, builder, reports, stack, temporaries, value, request);
                if (result !== "Continue") return result;
                continue;
            }
            const interfaces = builder.instances.interfaces;
            const supply = demand === null || !frame.enabled ? null : interfaces.supply(frame.node);
            if (demand !== null && supply !== null && !linkInterface(syntax, demand.headers, builder, frame.specialization, supply, reports)) {
                return builder.preparation.pending() ? this.suspend(builder, stack, temporaries, reports) : null;
            }
            let child = frame.input(syntax, builder, request !== null, this.initializers);
            let selected: InputMode | null = null;
            if (frame.action.kind === "FixedArrayZero" || frame.action.kind === "FixedArrayElements") {
                if (frame.first === null) {
                    const type = frame.specialization === null ? frame.action.type : builder.instances.request(frame.specialization).type(types, frame.action.type);
                    frame.first = createArray(types, type, frame.action.kind === "FixedArrayZero", frame.site, reports);
                    if (frame.first === null) return null;
                }
                if (child !== null && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            }
            const action = frame.action;
            if (action.kind === "InitializeField" && child !== null && frame.next === 1) {
                const target = decision(builder, syntax.ungroup(syntax.child(frame.node, 0)));
                if (target.kind !== "FieldPlace") throw new Error("Missing initialized field");
                if (target.installation !== "Value") selected = bindingInput;
            }
            if (action.kind === "FunctionValue" || action.kind === "Closure") {
                if (request === null) throw new Error("Unexpected callable during scalar inquiry");
                if (this.functions === null) this.functions = new Functions();
                if (!this.functions.prepare(syntax, builder, types, frame, reports)) {
                    if (reports.stopped()) return null;
                    return failure(syntax, request, frame.node, stack, "CONST03", reports);
                }
            }
            if (action.kind === "Construct" && frame.first === null) {
                if (demand === null) throw new Error("Construction outside required evaluation");
                const type = frame.specialization === null ? action.type : builder.instances.request(frame.specialization).type(types, action.type);
                if (this.layouts === null) this.layouts = new Layouts();
                frame.first = this.layouts.create(syntax, demand.headers, type, frame.site, reports);
                if (frame.first === null) return null;
                if (frame.invocation !== null) frame.invocation.installReceiver(frame.first);
            }
            if (frame.invocation !== null) {
                const signature = selectedSignature(action);
                if (request === null || signature === null) throw new Error("Unexpected runtime call");
                const binding = types.resultBinding(signature);
                frame.invocation.loan = action.kind !== "Construct" && binding.access !== "Value";
                if (child !== null) {
                    const first = syntax.firstArgument(frame.node);
                    const passing = frame.next < first ? null : types.parameterAccess(signature, frame.next - first);
                    if (passing === "OwnedArgument"
                        || (passing === null && action.kind === "MethodCall" && action.target.access === "Owned")) {
                        selected = ownerInput;
                    } else if (passing === "MutArgument") {
                        const actual = syntax.ungroup(child);
                        const place = decision(builder, actual);
                        if (frame.environment !== null && frame.environment.captures === null
                            && (place.kind === "LocalRead" || place.kind === "ParameterRead"
                            || place.kind === "Receiver")) {
                            const input = reports.induced(syntax.span(child), frame.site);
                            if (!reports.admitOperation(input) || !reports.admitEvaluation(input, frame.active, true, scalarBytes)) return null;
                            frame.invocation.argument(frame.environment.address(place));
                            frame.next += 1;
                            continue;
                        }
                        selected = mutableInput;
                    } else if (passing === "ReadArgument" && binding.count() !== 0) selected = readInput;
                    else if (passing === null && action.kind === "MethodCall" && action.target.access !== "Owned"
                        && (action.target.access === "Mut" || binding.count() !== 0)) selected = readInput;
                    if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                } else if (frame.callable !== null && syntax.kind(frame.callable.site) === "Arrow") {
                    const arrow = frame.callable.site;
                    if (!frame.running) {
                        if (this.functions === null) throw new Error("Missing arrow environment");
                        frame.invocation.specialization = frame.callable.creator;
                        if (!frame.invocation.enterArrow(syntax, arrow, frame.callable.environment, frame.site, reports)) return null;
                        if (!frame.commit(temporaries, reports)) return null;
                        frame.running = true;
                    }
                    child = frame.invocation.next(syntax, builder, syntax.arrowBody(arrow), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                } else {
                    const linked = frame.witness !== null && action.kind === "MethodCall"
                        ? interfaces.table(frame.witness).implementation(action.target.declaration)
                        : builder.instances.target(frame.specialization, frame.node);
                    const indirect = frame.callable === null ? null : decision(builder, frame.callable.site);
                    const method = action.kind === "MethodCall" ? action.target : null;
                    const call = action.kind === "OperatorCall" || action.kind === "OperatorUpdate" ? action
                        : action.kind === "SourceCall" ? action.target : indirect !== null && indirect.kind === "FunctionValue" ? indirect : method;
                    const destination = linked ?? (action.kind === "Construct" ? action.initializer : call);
                    if (destination === null) throw new Error("Missing call destination");
                    const target = destination.declaration;
                    const body = builder.checkedBody(target);
                    if (body === null) {
                        builder.preparation.need(syntax, target, frame.node, reports, null);
                        return this.suspend(builder, stack, temporaries, reports);
                    }
                    if (!frame.running && syntax.isTemplate(target.index())) {
                        const actuals = call === null ? null : call.actuals;
                        const receiver = action.kind === "Construct" ? action.type : method === null || method.access === "Static"
                            ? null : decision(builder, method.base).type;
                        if (!reports.admitWork("specialization", (actuals === null ? 0 : actuals.count) + 1, syntax.span(frame.node))) return null;
                        let instance: InstanceId | null;
                        if (linked !== null) instance = linked.specialization;
                        else {
                            if (frame.specialization !== null) throw new Error("Missing closed call destination");
                            const key = types.sequence(actuals, receiver);
                            instance = key === null ? null : builder.instances.find(target, key);
                        }
                        let started = false;
                        if (instance !== null) {
                            const expansion = builder.instances.request(instance);
                            if (expansion.checking()) return failure(syntax, request, frame.node, stack, "CONST02", reports);
                            if (expansion.failed()) return null;
                            started = expansion.started();
                        }
                        if (!started) {
                            builder.preparation.requireApplication(new Application(target, receiver, actuals, signature, frame.node, instance));
                            return this.suspend(builder, stack, temporaries, reports);
                        }
                        frame.invocation.specialization = instance;
                    }
                    if (!frame.running && !frame.commit(temporaries, reports)) return null;
                    frame.running = true;
                    child = frame.invocation.next(syntax, builder, body.body(), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                }
                if (child === null) {
                    if (frame.invocation.release !== null) {
                        const task = leave(syntax, this.functions, frame, reports);
                        if (reports.stopped()) return null;
                        if (task !== null) appendRow<Step>(stack, task);
                        continue;
                    }
                    const escaped = frame.invocation.takeFailure();
                    if (escaped !== null) {
                        if (!propagate(syntax, types, request, frame.node, stack, temporaryCount(temporaries), escaped, reports)) return null;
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
                    return this.suspend(builder, stack, temporaries, reports);
                }
                const input = frame.inputSite(syntax, child, reports);
                if (!reports.admitOperation(input)) return null;
                const enabled = frame.executeNext();
                if (!frame.running) frame.next += 1;
                const environment = frame.running ? frame.invocation : frame.action.kind === "ConstantRead" ? null : frame.environment;
                const staticInput = frame.staticInput || (environment === null
                    && (frame.action.kind === "LocalRead" || frame.action.kind === "LocalCopy"));
                if (request !== null && !enabled && !staticInput) continue;
                const mode = selected ?? frame.delivery();
                const slot = environment === null ? this.index.lookup(child.index(), answer) : null;
                if (slot !== null) {
                    const fact = rowAt(this.values, slot);
                    if (request !== null && (fact === "Dynamic" || (enabled && fact === "Fault"))) {
                        return failure(syntax, request, child, stack, "CONST03", reports);
                    }
                    if (fact === "Dynamic") return this.dynamic(stack, builder.preparation.trial(),
                        this.index.lookup(child.index(), deferred) !== null);
                    frame.take(enabled ? fact : null, null, mode);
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
                const specialization = environment === null ? this.owner : environment.specialization;
                if (request !== null && action.kind === "Comptime" && action.ready(specialization === null ? 0 : specialization.key()) === null) {
                    if (this.index.insert(child.index(), attempted, request.index()) !== null) return null;
                }
                if (!eligible(syntax, types, action, request !== null && !staticInput, environment !== null, builder.instances, specialization)) {
                    return request === null ? this.dynamic(stack, builder.preparation.trial(), false) : failure(syntax, request, child, stack, "CONST03", reports);
                }
                const active = frame.active + (frame.invocation === null ? 0 : frame.invocation.depth());
                if (!reports.admitEvaluation(input, active, enabled, frameBytes)) return null;
                const start = frame.running || frame.action.kind === "ConstantRead" || frame.action.kind === "Comptime"
                    ? temporaryCount(temporaries) : null;
                appendRow<Step>(stack, new Frame(child, action, enabled, input, staticInput, active + 1, environment,
                    specialization, mode, start));
                if (environment !== null && environment.captures !== null
                    && !captured(syntax, builder, this.functions, stack, reports)) return null;
                continue;
            }
            if (frame.enabled && frame.action.kind === "ConstantRead" && !this.initializers
                && builder.preparation.current() !== null && builder.action(frame.action.definition) === null) {
                if (truth && builder.preparation.active(frame.action.declaration)) return "Dynamic";
                builder.preparation.need(syntax, frame.action.declaration, frame.node, reports, null);
                return this.suspend(builder, stack, temporaries, reports);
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
                if (slot !== null) value = rowAt(this.values, slot);
            }
            if (value === "ShiftRange" || value === "Overflow" || value === "ZeroDivisor" || value === "ConversionRange" || value === "Bounds") {
                if (request !== null) {
                    if (frame.staticInput) return failure(syntax, request, frame.node, stack, "CONST03", reports);
                    if ((value === "ShiftRange" || value === "Bounds") && frame.environment === null
                        && (this.initializers || this.owner !== null)) {
                        const input = syntax.child(frame.node, 1);
                        const trail = reports.suspendEvaluation(frame.active);
                        const fact = this.operand(syntax, builder, types, input, reports);
                        reports.resumeEvaluation(frame.active, trail);
                        if (fact === null || fact.value !== null) return null;
                    }
                    if (!propagateFault(syntax, types, request, frame.node, stack, temporaryCount(temporaries), value, reports)) return null;
                    continue;
                }
                value = "Fault";
            }
            if (value === null && frame.enabled && frame.environment === null && request !== null) {
                return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (value === "Dynamic" && request !== null && frame.action.kind === "ConstantRead") return null;
            if (value === "Dynamic") return request === null ? this.dynamic(stack, builder.preparation.trial(), false)
                : failure(syntax, request, frame.node, stack, "CONST03", reports);
            if (request !== null && frame.action.kind === "Comptime" && frame.action.ready(frame.specialization === null ? 0 : frame.specialization.key()) === null && value !== null) {
                if (value === "Fault") throw new Error("Fault cannot be materialized");
                value = transfer(value, false, frame.site, frame.active, reports);
                if (value === null) {
                    return failure(syntax, request, frame.node, stack, "CONST03", reports);
                }
                if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                frame.action.resolve(frame.specialization === null ? 0 : frame.specialization.key(), value);
            }
            if (request !== null && value !== null && value !== "Fault" && frame.copies()) {
                value = transfer(value, true, frame.site, frame.active, reports);
                if (value === null) return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            const witness = supply === null ? null : interfaces.witness(frame.specialization, frame.node);
            if (witness !== null && value !== null && value !== "Fault" && value !== "Absence") {
                const payload = aggregate(value);
                if (payload === null || payload.type.index() !== witness.source.index()) throw new Error("Crossed interface delivery");
                if (!reports.admitEvaluationBytes(frame.site, frame.cell === null ? 16 : 32)) return null;
                value = new InterfaceValue(witness.destination, payload, witness.ordinal);
                if (frame.cell !== null) frame.cell = new Location(value, 0);
            }
            if (frame.action.kind === "FixedArrayElements" && !frame.commit(temporaries, reports)) return null;
            if (frame.replacement()) {
                if (value === null || value === "Fault") throw new Error("Missing replacement value");
                const slot = builder.releaseAt(frame.node, frame.specialization);
                if (slot !== null && (slot.role === "Overwrite" || slot.role === "Installation")) {
                    if (slot.role === "Installation" && !reports.admitEvaluationBytes(frame.site, 4)) return null;
                    const old = frame.prior(syntax, builder);
                    if (old !== null) {
                        const child = release(syntax, this.functions, old, slot.source, frame.site, frame.active, reports);
                        if (reports.stopped()) return null;
                        if (child !== null) {
                            if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                            frame.pending = new Delivery(value, true);
                            appendRow<Step>(stack, child);
                            continue;
                        }
                    }
                }
                value = frame.update(syntax, builder, value);
            }
            if (request !== null && value !== null && value !== "Fault" && frame.needsRelease(builder, value)) {
                if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
                if (temporaries === null) temporaries = createList<Temporary>();
                frame.forwarded = rowCount(temporaries);
                appendRow(temporaries, new Temporary(frame.node, value));
            }
            const result = this.deliver(syntax, types, builder, reports, stack, temporaries, value, request);
            if (result !== "Continue") return result;
        }
        throw new Error("Empty scalar request");
    }

    private deliver(this: mut<ScalarFacts>, syntax: Syntax, types: Types, builder: BodyBuilder, reports: mut<Reports>,
        stack: mut<List<Step>>, temporaries: mut<List<Temporary> | null>, value: Fact | null,
        request: NodeId | null): Fact | "Continue" | null {
        const depth = rowCount(stack);
        const previous = depth === 1 ? null : rowAt(stack, depth - 2);
        const readsConstant = previous !== null && previous.kind === "Expression" && previous.action.kind === "ConstantRead";
        let frame = editLast(stack);
        if (frame.kind !== "Expression") throw new Error("Missing expression result");
        const task = drain(syntax, this.functions, temporaries, frame, reports);
        if (reports.stopped()) return null;
        if (task !== null) {
            if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved cleanup result");
            if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            frame.pending = new Delivery(value, false);
            appendRow<Step>(stack, task);
            return "Continue";
        }
        if (request !== null && value !== null && value !== "Dynamic" && value !== "Fault" && frame.action.kind !== "Comptime"
            && (depth === 1 || readsConstant) && transfer(value, false, frame.site, frame.active, reports) === null) {
            return failure(syntax, request, frame.node, stack, "CONST03", reports);
        }
        const finished = popRow(stack);
        if (depth === 1) return value;
        if (finished.kind !== "Expression") throw new Error("Expected completed expression");
        let parent = editLast(stack);
        const throwing = parent.invocation === null ? null : parent.invocation.throwSite();
        if (throwing !== null) {
            if (request === null || value === null || value === "Dynamic" || value === "Fault" || value === true || value === false
                || value === "Absence" || value.kind !== "Error") throw new Error("Missing checked throw operand");
            return propagate(syntax, types, request, throwing, stack, temporaryCount(temporaries), value, reports) ? "Continue" : null;
        }
        if (parent.kind === "Release") {
            if (parent.invocation === null || value === "Fault" || value === "Dynamic") throw new Error("Invalid hook delivery");
            parent.invocation.receive(value, finished.cell);
        } else {
            if (parent.action.kind === "ConstantRead") builder.preparation.answered(parent.action.declaration);
            if (readsConstant || parent.action.kind === "LocalRead" || parent.action.kind === "LocalCopy") {
                this.remember(finished.node, value);
            }
            if (finished.forwarded !== null && finished.demand.owning()) {
                if (temporaries === null) throw new Error("Missing temporary handoff");
                parent.handoff(temporaries, finished.forwarded);
            }
            parent.take(value, finished.cell, finished.demand);
        }
        return "Continue";
    }

    unavailable(this: mut<ScalarFacts>, node: NodeId): void {
        this.index.insert(node.index(), requester, node.index());
    }

    request(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, headers: Headers, node: NodeId,
        reports: mut<Reports>): boolean {
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(syntax.child(node, 0)), 0));
        if (!reports.admitOperation(site)) return false;
        const action = builder.action(node);
        if (action === null || action.kind !== "Comptime") throw new Error("Expected explicit request");
        if (action.ready(this.owner === null ? 0 : this.owner.key()) !== null) return true;
        if (this.index.lookup(node.index(), attempted) !== null && !this.resuming(node)) return false;
        return this.read(syntax, builder, headers.types(), node, reports, new Demand(node, headers), site, false) !== null;
    }

    require(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, headers: Headers, definition: NodeId,
        reports: mut<Reports>): ConstantValue | null {
        const node = syntax.constantValue(definition);
        const request = syntax.definitionName(definition);
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(request), 0));
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior === null && this.index.lookup(node.index(), requester) !== null && !this.resuming(node)) return null;
        const value = prior === null ? this.read(syntax, builder, headers.types(), node, reports, new Demand(request, headers), site,
            false)
            : rowAt(this.values, prior);
        if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved mandatory value");
        const result = constantValue(value);
        if (result === null || !reports.admitEvaluationBytes(site, scalarBytes)) return null;
        return result;
    }

    truth(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>): BranchOutcome | null {
        const answer = this.query(syntax, builder, types, node, reports, true);
        if (answer === null) return null;
        return answer.value === true ? "Then" : answer.value === false ? "Else" : "Either";
    }

    operand(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>): Operand | null {
        return this.query(syntax, builder, types, node, reports, false);
    }

    private query(this: mut<ScalarFacts>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        reports: mut<Reports>, truth: boolean): Operand | null {
        const site = new EvaluationSite(syntax.span(node), 0);
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior !== null) {
            if (builder.preparation.trial() && this.index.lookup(node.index(), deferred) !== null) this.pendingTest = true;
            return operandOf(rowAt(this.values, prior));
        }
        const value = this.read(syntax, builder, types, node, reports, null, site, truth);
        if (value === null) {
            if (!reports.stopped() && !builder.preparation.pending() && !reports.hasErrors()) throw new Error("Unresolved constant");
            return null;
        }
        const result = operandOf(value);
        if (!truth || value !== "Dynamic") this.remember(node, value);
        return result;
    }
}
