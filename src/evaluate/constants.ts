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
import { aggregate, type ConstantNumber, type ConstantValue, constantValue, InterfaceValue, Location } from "../types/value.js";
import { createArray } from "./collections.js";
import { captured, executionTrail, failure, propagate, propagateFault } from "./continuations.js";
import { Functions } from "./functions.js";
import {
    bindingInput, decision, Delivery, eligible, type Fact, Frame, frameBytes, type InputMode, mutableInput,
    ownerInput, readInput, scalarBytes, scratchBytes, Temporary, temporaryCount, valueInput
} from "./frame.js";
import { Calls } from "./slots.js";
import { drain, leave, liveDepth, popStep, release, type Step } from "./release.js";
import { Layouts, transfer } from "./storage.js";


const answer: uint32 = 0;
const eligibleOnly: uint32 = 1;
const requester: uint32 = 2;
const attempted: uint32 = 3;
const deferred: uint32 = 4;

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
    calls: Calls;
    temporaries: List<Temporary> | null;
    trail: EvaluationTrail;

    constructor(stack: owned<List<Step>>, calls: owned<Calls>, temporaries: owned<List<Temporary> | null>, trail: owned<EvaluationTrail>) {
        this.trail = trail;
        this.stack = stack;
        this.calls = calls;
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

    private dynamic(this: mut<ScalarFacts>, stack: mut<List<Step>>, calls: mut<Calls>, trial: boolean, deferredInput: boolean): Fact {
        let pending = deferredInput;
        while (rowCount(stack) > 1) {
            const input = popStep(stack, calls);
            const parent = rowAt(stack, rowCount(stack) - 1);
            if (parent.kind !== "Expression" || input.kind !== "Expression") throw new Error("Cleanup in ordinary fact query");
            const consumer = parent.role;
            if (trial && input.role === "Comptime") pending = true;
            if (consumer === "LocalRead" || consumer === "LocalCopy") {
                this.remember(input.node, "Dynamic");
                if (pending) this.index.insert(input.node.index(), deferred, 0);
            }
        }
        const root = popStep(stack, calls);
        if (trial && (pending || (root.kind === "Expression" && root.role === "Comptime"))) {
            this.pendingTest = true;
            this.index.insert(root.node.index(), deferred, 0);
        }
        return "Dynamic";
    }

    private resuming(root: NodeId): boolean {
        const count = rowCount(this.suspended);
        return count !== 0 && rowAt(rowAt(this.suspended, count - 1).stack, 0).node.index() === root.index();
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, root: NodeId,
        reports: mut<Reports>, request: NodeId | null, site: EvaluationSite, truth: boolean): Fact | null {
        if (this.resuming(root)) {
            let saved = popRow(this.suspended);
            reports.resumeEvaluation(liveDepth(rowAt(saved.stack, rowCount(saved.stack) - 1)), saved.trail);
            return this.execute(syntax, builder, headers, saved.stack, saved.calls, saved.temporaries, reports, request, truth);
        }
        let stack = createList<Step>();
        let calls = new Calls();
        const initial = decision(builder, root);
        if (request !== null) {
            this.index.insert(root.index(), requester, request.index());
            if (initial.kind === "Comptime") this.index.insert(root.index(), attempted, request.index());
        }
        if (!eligible(syntax, headers.types(), initial, request !== null, false, builder.instances, this.owner)) return request === null ? "Dynamic" : failure(syntax, request, root, stack, "CONST03", reports);

        if (!reports.admitEvaluation(site, 0, true, frameBytes)) return null;
        appendRow<Step>(stack, new Frame(calls, root, initial, true, site, false, 1, null, this.owner, valueInput, 0));
        return this.execute(syntax, builder, headers, stack, calls, null, reports, request, truth);
    }

    private suspend(this: mut<ScalarFacts>, builder: BodyBuilder, stack: owned<List<Step>>,
        calls: owned<Calls>, temporaries: owned<List<Temporary> | null>, reports: mut<Reports>): null {
        if ((this.initializers || this.owner !== null) && builder.preparation.pending()) {
            const trail = reports.suspendEvaluation(liveDepth(rowAt(stack, rowCount(stack) - 1)));
            appendRow(this.suspended, new Suspended(stack, calls, temporaries, trail));
        }
        return null;
    }

    private execute(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, stack: owned<List<Step>>,
        calls: owned<Calls>, temporaries: owned<List<Temporary> | null>, reports: mut<Reports>, request: NodeId | null, truth: boolean): Fact | null {
        while (rowCount(stack) !== 0) {
            let frame = editLast(stack);
            if (frame.kind === "Release") {
                if (request === null) throw new Error("Release in ordinary fact query");
                const child = frame.next(calls, syntax, builder, headers, reports);
                if (reports.stopped() || child === "Failed") return null;
                if (builder.preparation.pending()) return this.suspend(builder, stack, calls, temporaries, reports);
                if (child === "Cycle") return failure(syntax, request, frame.node, stack, "CONST02", reports);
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
                    const specialization = calls.at(call.id).specialization;
                    if (!eligible(syntax, headers.types(), action, true, true, builder.instances, specialization)) {
                        return failure(syntax, request, child, stack, "CONST03", reports);
                    }
                    const active = liveDepth(frame);
                    if (!reports.admitEvaluation(site, active, true, frameBytes)) return null;
                    const input = new Frame(calls, child, action, true, site, false, active + 1, call.id, specialization,
                        valueInput, temporaryCount(temporaries));
                    appendRow<Step>(stack, input);
                } else {
                    const error = frame.invocation === null ? null : frame.invocation.takeFailure();
                    if (error !== null) {
                        if (!propagate(syntax, headers.editTypes(), request, frame.node, stack, calls,
                            temporaryCount(temporaries), error, reports)) return null;
                    } else {
                        const task = frame.descend(syntax, this.functions, reports);
                        if (reports.stopped()) return null;
                        if (task === null) popStep(stack, calls);
                        else appendRow<Step>(stack, task);
                    }
                }
                continue;
            }
            if (frame.pending !== null) {
                if (request === null) throw new Error("Unrequested continuation");
                const pending = frame.pending;
                if (pending.kind === "Error") {
                    if (frame.role === "Construct" && frame.running && frame.first !== null) {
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
                    const completed = popStep(stack, calls);
                    if (completed.kind !== "Expression" || completed.pending === null || completed.pending.kind !== "Error") {
                        throw new Error("Missing pending failure");
                    }
                    if (!propagate(syntax, headers.editTypes(), request, completed.node, stack, calls,
                        temporaryCount(temporaries), completed.pending, reports)) return null;
                    continue;
                }
                frame.pending = null;
                let value = pending.value;
                if (pending.replace) {
                    if (value === null) throw new Error("Missing replacement");
                    value = frame.update(calls, syntax, builder, value);
                }
                const result = this.deliver(syntax, headers, builder, reports, stack, calls, temporaries, value, request);
                if (result !== "Continue") return result;
                continue;
            }
            const supply = request === null || !frame.enabled ? null : builder.instances.interfaces.supply(frame.node);
            if (request !== null && supply !== null && !linkInterface(syntax, headers, builder, frame.specialization, supply, reports)) {
                return builder.preparation.pending() ? this.suspend(builder, stack, calls, temporaries, reports) : null;
            }
            const action = decision(builder, frame.node);
            if (frame.role !== action.kind) throw new Error("Changed operation during evaluation");
            let child = frame.input(syntax, builder, action, request !== null, this.initializers);
            let selected: InputMode | null = null;
            if (action.kind === "FixedArrayZero" || action.kind === "FixedArrayElements") {
                if (frame.first === null) {
                    const type = frame.specialization === null ? action.type : builder.instances.request(frame.specialization).type(headers.types(), action.type);
                    frame.first = createArray(headers.types(), type, action.kind === "FixedArrayZero", frame.site, reports);
                    if (frame.first === null) return null;
                }
                if (child !== null && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            }
            if (action.kind === "InitializeField" && child !== null && frame.next === 1) {
                const target = decision(builder, syntax.ungroup(syntax.child(frame.node, 0)));
                if (target.kind !== "FieldPlace") throw new Error("Missing initialized field");
                if (target.installation !== "Value") selected = bindingInput;
            }
            if (action.kind === "FunctionValue" || action.kind === "Closure") {
                if (request === null) throw new Error("Unexpected callable during scalar inquiry");
                if (this.functions === null) this.functions = new Functions();
                if (!this.functions.prepare(syntax, builder, headers.types(), calls, frame, reports)) {
                    if (reports.stopped()) return null;
                    return failure(syntax, request, frame.node, stack, "CONST03", reports);
                }
            }
            if (action.kind === "Construct" && frame.first === null) {
                if (request === null) throw new Error("Construction outside required evaluation");
                const type = frame.specialization === null ? action.type : builder.instances.request(frame.specialization).type(headers.types(), action.type);
                if (this.layouts === null) this.layouts = new Layouts();
                frame.first = this.layouts.create(syntax, builder.bindings, headers, type, frame.site, reports);
                if (frame.first === null) return null;
                if (frame.invocation !== null) calls.edit(frame.invocation.id).installReceiver(frame.first);
            }
            if (frame.invocation !== null) {
                const signature = selectedSignature(action);
                if (request === null || signature === null) throw new Error("Unexpected runtime call");
                const binding = headers.types().resultBinding(signature);
                frame.invocation.loan = action.kind !== "Construct" && binding.access !== "Value";
                if (child !== null) {
                    const first = syntax.firstArgument(frame.node);
                    const passing = frame.next < first ? null : headers.types().parameterAccess(signature, frame.next - first);
                    if (passing === "OwnedArgument"
                        || (passing === null && action.kind === "MethodCall" && action.target.access === "Owned")) {
                        selected = ownerInput;
                    } else if (passing === "MutArgument") {
                        const actual = syntax.ungroup(child);
                        const place = decision(builder, actual);
                        if (frame.environment !== null && calls.at(frame.environment).captures === null
                            && (place.kind === "LocalRead" || place.kind === "ParameterRead"
                            || place.kind === "Receiver")) {
                            const input = reports.induced(syntax.span(child), frame.site);
                            if (!reports.admitOperation(input) || !reports.admitEvaluation(input, frame.active, true, scalarBytes)) return null;
                            const address = calls.at(frame.environment).address(place);
                            calls.edit(frame.invocation.id).argument(address);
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
                        calls.edit(frame.invocation.id).specialization = frame.callable.creator;
                        if (!frame.invocation.enterArrow(calls, syntax, arrow, frame.callable.environment, frame.site, reports)) return null;
                        if (!frame.commit(temporaries, reports)) return null;
                        frame.running = true;
                    }
                    child = frame.invocation.next(calls, syntax, builder, syntax.arrowBody(arrow), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                } else {
                    const linked = frame.witness !== null && action.kind === "MethodCall"
                        ? builder.instances.interfaces.table(frame.witness).implementation(action.target.declaration)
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
                        return this.suspend(builder, stack, calls, temporaries, reports);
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
                            const key = headers.types().sequence(actuals, receiver);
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
                            return this.suspend(builder, stack, calls, temporaries, reports);
                        }
                        calls.edit(frame.invocation.id).specialization = instance;
                    }
                    if (!frame.running && !frame.commit(temporaries, reports)) return null;
                    frame.running = true;
                    child = frame.invocation.next(calls, syntax, builder, body.body(), frame.site, frame.active, reports);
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
                        if (!propagate(syntax, headers.editTypes(), request, frame.node, stack, calls, temporaryCount(temporaries), escaped, reports)) return null;
                        continue;
                    }
                }
            }
            if (child !== null) {
                if (action.kind === "ConstantRead" && frame.executeNext() && !builder.preparation.typed(action.declaration)) {
                    const target = action.declaration;
                    const trail = builder.preparation.typing(target) ? executionTrail(syntax, stack, frame.node, reports) : null;
                    if (reports.stopped()) return null;
                    builder.preparation.needType(syntax, target, frame.node, reports, trail);
                    return this.suspend(builder, stack, calls, temporaries, reports);
                }
                const input = frame.inputSite(syntax, child, reports);
                if (!reports.admitOperation(input)) return null;
                const enabled = frame.executeNext();
                if (!frame.running) frame.next += 1;
                const environment = frame.inputCall();
                const staticInput = frame.staticInput || (environment === null
                    && (action.kind === "LocalRead" || action.kind === "LocalCopy"));
                if (request !== null && !enabled && !staticInput) continue;
                const mode = selected ?? frame.delivery(action);
                const slot = environment === null ? this.index.lookup(child.index(), answer) : null;
                if (slot !== null) {
                    const fact = rowAt(this.values, slot);
                    if (request !== null && (fact === "Dynamic" || (enabled && fact === "Fault"))) {
                        return failure(syntax, request, child, stack, "CONST03", reports);
                    }
                    if (fact === "Dynamic") return this.dynamic(stack, calls, builder.preparation.trial(),
                        this.index.lookup(child.index(), deferred) !== null);
                    frame.take(calls, enabled ? fact : null, null, mode);
                    continue;
                }
                if (!enabled && this.index.lookup(child.index(), eligibleOnly) !== null) continue;
                if (request !== null && action.kind === "ConstantRead") {
                    const declaration = action.declaration;
                    const pending = this.index.insert(child.index(), requester, request.index());
                    if (pending !== null) {
                        if (pending === request.index()) return failure(syntax, request, frame.node, stack, "CONST02", reports);
                        if (builder.preparation.active(declaration)) {
                            const execution = executionTrail(syntax, stack, frame.node, reports);
                            if (execution === null) return null;
                            builder.preparation.need(syntax, declaration, frame.node, reports, execution);
                        }
                        return null;
                    }
                    builder.preparation.follow(declaration);
                }
                const inputAction = decision(builder, child);
                const specialization = environment === null ? this.owner : calls.at(environment).specialization;
                if (request !== null && inputAction.kind === "Comptime" && inputAction.ready(specialization === null ? 0 : specialization.key()) === null) {
                    if (this.index.insert(child.index(), attempted, request.index()) !== null) return null;
                }
                if (!eligible(syntax, headers.types(), inputAction, request !== null && !staticInput, environment !== null, builder.instances, specialization)) {
                    return request === null ? this.dynamic(stack, calls, builder.preparation.trial(), false) : failure(syntax, request, child, stack, "CONST03", reports);
                }
                const active = liveDepth(frame);
                if (!reports.admitEvaluation(input, active, enabled, frameBytes)) return null;
                const start = frame.running || frame.role === "ConstantRead" || frame.role === "Comptime"
                    ? temporaryCount(temporaries) : null;
                const next = new Frame(calls, child, inputAction, enabled, input, staticInput, active + 1, environment,
                    specialization, mode, start);
                appendRow<Step>(stack, next);
                if (environment !== null && calls.at(environment).captures !== null
                    && !captured(syntax, builder, this.functions, stack, calls, reports)) return null;
                continue;
            }
            if (frame.enabled && action.kind === "ConstantRead" && !this.initializers
                && builder.preparation.current() !== null && builder.action(action.definition) === null) {
                const declaration = action.declaration;
                if (truth && builder.preparation.active(declaration)) return "Dynamic";
                builder.preparation.need(syntax, declaration, frame.node, reports, null);
                return this.suspend(builder, stack, calls, temporaries, reports);
            }
            if ((action.kind === "BindLocal" || action.kind === "DeclareLocal")
                && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            if (frame.enabled && (action.kind === "Convert" || action.kind === "Arithmetic" || action.kind === "Compound")
                && frame.first !== "Fault" && frame.last !== "Fault" && !reports.admitEvaluationBytes(frame.site, scratchBytes)) return null;
            let value = frame.complete(calls, syntax, builder, headers.types(), this.codec, reports);
            if (reports.stopped()) return null;
            if (value === "Dynamic" && action.kind === "ConstantRead" && this.initializers) {
                const initializer = syntax.constantValue(action.definition);
                const slot = this.index.lookup(initializer.index(), answer);
                if (slot !== null) value = rowAt(this.values, slot);
            }
            const copies = request !== null && frame.copies(action);
            const materialize = request !== null && action.kind === "Comptime"
                && action.ready(frame.specialization === null ? 0 : frame.specialization.key()) === null;
            if (value === "ShiftRange" || value === "Overflow" || value === "ZeroDivisor" || value === "ConversionRange" || value === "Bounds") {
                if (request !== null) {
                    if (frame.staticInput) return failure(syntax, request, frame.node, stack, "CONST03", reports);
                    if ((value === "ShiftRange" || value === "Bounds") && frame.environment === null
                        && (this.initializers || this.owner !== null)) {
                        const input = syntax.child(frame.node, 1);
                        const active = liveDepth(frame);
                        const trail = reports.suspendEvaluation(active);
                        const fact = this.operand(syntax, builder, headers, input, reports);
                        reports.resumeEvaluation(active, trail);
                        if (fact === null || fact.value !== null) return null;
                    }
                    if (!propagateFault(syntax, headers.editTypes(), request, frame.node, stack, calls, temporaryCount(temporaries), value, reports)) return null;
                    continue;
                }
                value = "Fault";
            }
            if (value === null && frame.enabled && frame.environment === null && request !== null) {
                return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            if (value === "Dynamic" && request !== null && frame.role === "ConstantRead") return null;
            if (value === "Dynamic") return request === null ? this.dynamic(stack, calls, builder.preparation.trial(), false)
                : failure(syntax, request, frame.node, stack, "CONST03", reports);
            if (materialize && value !== null) {
                if (value === "Fault") throw new Error("Fault cannot be materialized");
                value = transfer(value, false, frame.site, frame.active, reports);
                if (value === null) {
                    return failure(syntax, request, frame.node, stack, "CONST03", reports);
                }
                if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                builder.resolveComptime(frame.node, frame.specialization, value);
            }
            if (copies && value !== null && value !== "Fault") {
                value = transfer(value, true, frame.site, frame.active, reports);
                if (value === null) return failure(syntax, request, frame.node, stack, "CONST03", reports);
            }
            const id = supply === null ? null : builder.instances.interfaces.witness(frame.specialization, frame.node);
            if (id !== null && value !== null && value !== "Fault" && value !== "Absence") {
                const witness = builder.instances.interfaces.table(id);
                const payload = aggregate(value);
                if (payload === null || payload.type.index() !== witness.source.index()) throw new Error("Crossed interface delivery");
                if (!reports.admitEvaluationBytes(frame.site, frame.cell === null ? 16 : 32)) return null;
                value = new InterfaceValue(witness.destination, payload, id);
                if (frame.cell !== null) frame.cell = new Location(value, 0);
            }
            if (frame.role === "FixedArrayElements" && !frame.commit(temporaries, reports)) return null;
            if (frame.replacement()) {
                if (value === null || value === "Fault") throw new Error("Missing replacement value");
                const slot = builder.releaseAt(frame.node, frame.specialization);
                if (slot !== null && (slot.role === "Overwrite" || slot.role === "Installation")) {
                    if (slot.role === "Installation" && !reports.admitEvaluationBytes(frame.site, 4)) return null;
                    const old = frame.prior(calls, syntax, builder);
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
                value = frame.update(calls, syntax, builder, value);
            }
            if (request !== null && value !== null && value !== "Fault" && frame.needsRelease(builder, value)) {
                if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
                if (temporaries === null) temporaries = createList<Temporary>();
                frame.forwarded = rowCount(temporaries);
                appendRow(temporaries, new Temporary(frame.node, value));
            }
            const result = this.deliver(syntax, headers, builder, reports, stack, calls, temporaries, value, request);
            if (result !== "Continue") return result;
        }
        throw new Error("Empty scalar request");
    }

    private deliver(this: mut<ScalarFacts>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, reports: mut<Reports>,
        stack: mut<List<Step>>, calls: mut<Calls>, temporaries: mut<List<Temporary> | null>, value: Fact | null,
        request: NodeId | null): Fact | "Continue" | null {
        const depth = rowCount(stack);
        const previous = depth === 1 ? null : rowAt(stack, depth - 2);
        const readsConstant = previous !== null && previous.kind === "Expression" && previous.role === "ConstantRead";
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
        if (request !== null && value !== null && value !== "Dynamic" && value !== "Fault" && frame.role !== "Comptime"
            && (depth === 1 || readsConstant) && transfer(value, false, frame.site, frame.active, reports) === null) {
            return failure(syntax, request, frame.node, stack, "CONST03", reports);
        }
        const finished = popStep(stack, calls);
        if (depth === 1) return value;
        if (finished.kind !== "Expression") throw new Error("Expected completed expression");
        let parent = editLast(stack);
        const throwing = parent.invocation === null ? null : parent.invocation.throwSite();
        if (throwing !== null) {
            if (request === null || value === null || value === "Dynamic" || value === "Fault" || value === true || value === false
                || value === "Absence" || value.kind !== "Error") throw new Error("Missing checked throw operand");
            return propagate(syntax, headers.editTypes(), request, throwing, stack, calls, temporaryCount(temporaries), value, reports) ? "Continue" : null;
        }
        if (parent.kind === "Release") {
            if (parent.invocation === null || value === "Fault" || value === "Dynamic") throw new Error("Invalid hook delivery");
            parent.invocation.receive(value, finished.cell);
        } else {
            if (parent.role === "ConstantRead") {
                const read = decision(builder, parent.node);
                if (read.kind !== "ConstantRead") throw new Error("Missing constant input");
                const declaration = read.declaration;
                builder.preparation.answered(declaration);
            }
            if (readsConstant || parent.role === "LocalRead" || parent.role === "LocalCopy") {
                this.remember(finished.node, value);
            }
            if (finished.forwarded !== null && finished.demand.owning()) {
                if (temporaries === null) throw new Error("Missing temporary handoff");
                parent.handoff(temporaries, finished.forwarded);
            }
            parent.take(calls, value, finished.cell, finished.demand);
        }
        return "Continue";
    }

    unavailable(this: mut<ScalarFacts>, node: NodeId): void {
        this.index.insert(node.index(), requester, node.index());
    }

    request(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): boolean {
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(syntax.child(node, 0)), 0));
        if (!reports.admitOperation(site)) return false;
        const action = builder.action(node);
        if (action === null || action.kind !== "Comptime") throw new Error("Expected explicit request");
        if (action.ready(this.owner === null ? 0 : this.owner.key()) !== null) return true;
        if (this.index.lookup(node.index(), attempted) !== null && !this.resuming(node)) return false;
        return this.read(syntax, builder, headers, node, reports, node, site, false) !== null;
    }

    require(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, definition: NodeId,
        reports: mut<Reports>): ConstantValue | null {
        const node = syntax.constantValue(definition);
        const request = syntax.definitionName(definition);
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(request), 0));
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior === null && this.index.lookup(node.index(), requester) !== null && !this.resuming(node)) return null;
        const value = prior === null ? this.read(syntax, builder, headers, node, reports, request, site,
            false)
            : rowAt(this.values, prior);
        if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved mandatory value");
        const result = constantValue(value);
        if (result === null || !reports.admitEvaluationBytes(site, scalarBytes)) return null;
        return result;
    }

    truth(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): BranchOutcome | null {
        const answer = this.query(syntax, builder, headers, node, reports, true);
        if (answer === null) return null;
        return answer.value === true ? "Then" : answer.value === false ? "Else" : "Either";
    }

    operand(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): Operand | null {
        return this.query(syntax, builder, headers, node, reports, false);
    }

    private query(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>, truth: boolean): Operand | null {
        const site = new EvaluationSite(syntax.span(node), 0);
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.index(), answer);
        if (prior !== null) {
            if (builder.preparation.trial() && this.index.lookup(node.index(), deferred) !== null) this.pendingTest = true;
            return operandOf(rowAt(this.values, prior));
        }
        const value = this.read(syntax, builder, headers, node, reports, null, site, truth);
        if (value === null) {
            if (!reports.stopped() && !builder.preparation.pending() && !reports.hasErrors()) throw new Error("Unresolved constant");
            return null;
        }
        const result = operandOf(value);
        if (!truth || value !== "Dynamic") this.remember(node, value);
        return result;
    }
}
