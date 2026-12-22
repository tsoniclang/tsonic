import { legacyArrowBody, legacyConstantValue, legacyDefinitionName, legacyFirstArgument, legacyIsTemplate,
    legacyKind, legacyUngroup, formArrow } from "../syntax/legacy.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import { issueCONST02, issueCONST03 } from "../diagnostics/codes.js";
import { actArithmetic, actBindLocal, actClosure, actCompound, actComptime, actConstantRead, actConstruct, actConvert,
    actDeclareLocal, actFieldPlace, actFixedArrayElements, actFixedArrayZero, actFunctionValue, actInitializeField,
    actLocalCopy, actLocalRead, actMethodCall, actParameterRead, actReceiver } from "../check/action-kinds.js";
import { type BranchOutcome, thenOnly, elseOnly, eitherArm } from "../check/control.js";
import { linkInterface } from "../check/witnesses.js";
import { activeExpansion, failedExpansion, queuedExpansion } from "../check/instances.js";
import { Application } from "../check/preparation.js";
import type { BodyBuilder } from "../check/contexts.js";
import { selectedSignature, selectedTypeArguments, sourceDeclaration } from "../check/call-targets.js";
import { instanceKey, type InstanceId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { EvaluationSite } from "../diagnostics/trail.js";
import type { Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type uint32 } from "../platform/core.js";
import { faultBounds, faultShiftRange } from "../model/operators.js";
import { Calculation } from "../types/arithmetic.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { InterfaceValue, Location, absent, aggregate, composite, direct, indirect, interfaceValue, runtime,
    type ConstantValue } from "../types/value.js";
import { createArray } from "./collections.js";
import { captured, executionTrail, failure, propagate, propagateFault } from "./continuations.js";
import { prepareCallable } from "./functions.js";
import { bindingInput, frameBytes, type InputMode, mutableInput, ownerInput, readInput, scalarBytes, scratchBytes,
    Temporary, temporaryCount, valueInput } from "./operands.js";
import { eligible } from "./eligibility.js";
import { Frame } from "./frame.js";
import { Calls } from "./slots.js";
import { drain, leave, liveDepth, release, Steps } from "./release.js";
import { duplicateValue, Layouts, publishValue } from "./storage.js";
import { type Fact, dynamicFact, failedFact, answer, eligibleOnly, requester, attempted, deferred, type Operand,
    operandOf } from "./facts.js";
import { Evaluation } from "./evaluation.js";
import { advanceCleanup } from "./cleanup.js";
import { deliver } from "./delivery.js";

export class ScalarFacts {
    private pendingTest: boolean;
    private layouts: Layouts | null;
    private index: PairIndex;
    private values: List<Fact>;
    private calculation: Calculation;
    private readonly initializers: boolean;
    private suspended: List<Evaluation>;

    private readonly owner: InstanceId | null;

    private constructor(initializers: boolean, owner: InstanceId | null) {
        this.pendingTest = false;
        this.layouts = null;
        this.index = new PairIndex();
        this.values = createList<Fact>();
        this.suspended = createList<Evaluation>();
        this.owner = owner;
        this.calculation = new Calculation();
        this.initializers = initializers;
    }

    static forInitializers(): ScalarFacts { return new ScalarFacts(true, null); }
    static forBody(owner: InstanceId | null): ScalarFacts { return new ScalarFacts(false, owner); }


    beginTest(this: mut<ScalarFacts>): void { this.pendingTest = false; }
    pendingTruth(): boolean { return this.pendingTest; }

    remember(this: mut<ScalarFacts>, node: NodeId, fact: Fact | null): void {
        if (fact === null) {
            this.index.insert(node.position, eligibleOnly, 0);
            return;
        }
        if (this.index.insert(node.position, answer, rowCount(this.values)) === null) appendRow(this.values, fact);
    }

    private dynamic(this: mut<ScalarFacts>, stack: mut<Steps>, calls: mut<Calls>, trial: boolean, deferredInput: boolean): Fact {
        let pending = deferredInput;
        while (stack.count() > 1) {
            const input = stack.pop(calls);
            const parent = stack.current();
            const consumer = parent.role;
            if (trial && input.role.same(actComptime)) pending = true;
            if (consumer.same(actLocalRead) || consumer.same(actLocalCopy)) {
                this.remember(input.node, dynamicFact);
                if (pending) this.index.insert(input.node.position, deferred, 0);
            }
        }
        const root = stack.pop(calls);
        if (trial && (pending || root.role.same(actComptime))) {
            this.pendingTest = true;
            this.index.insert(root.node.position, deferred, 0);
        }
        return dynamicFact;
    }

    private resuming(root: NodeId): boolean {
        const count = rowCount(this.suspended);
        return count !== 0 && rowAt(this.suspended, count - 1).stack.root().position === root.position;
    }

    private read(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, root: NodeId,
        reports: mut<Reports>, request: NodeId | null, site: EvaluationSite, truth: boolean): Fact | null {
        let run: Evaluation;
        if (this.resuming(root)) {
            run = popRow(this.suspended);
            if (run.trail === null) throw new Error("Missing suspended evaluation trail");
            const depth = run.depth();
            reports.resumeEvaluation(depth, run.trail);
            run.trail = null;
        } else {
            run = new Evaluation();
            const initial = builder.decision(root);
            if (request !== null) {
                this.index.insert(root.position, requester, request.position);
                if (initial.kind.same(actComptime)) this.index.insert(root.position, attempted, request.position);
            }
            if (!eligible(builder.output.ops, syntax, headers.types(), initial, request !== null, false, builder.output.instances, this.owner)) {
                return request === null ? dynamicFact : failure(syntax, request, root, run.stack, issueCONST03, reports);
            }
            if (!reports.admitEvaluation(site, 0, frameBytes)) return null;
            run.stack.push(new Frame(builder.output.ops, run.calls, root, initial, true, site, false, 1, null, this.owner, valueInput, 0));
        }
        const result = this.execute(syntax, builder, headers, run, reports, request, truth);
        if (run.trail !== null) {
            if (result !== null) throw new Error("Result from a suspended evaluation");
            appendRow(this.suspended, move(run));
        }
        return result;
    }

    private execute(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, run: mut<Evaluation>,
        reports: mut<Reports>, request: NodeId | null, truth: boolean): Fact | null {
        while (run.stack.count() !== 0) {
            if (run.stack.releasing()) {
                if (advanceCleanup(syntax, builder, headers, run, reports, request,
                    this.initializers || this.owner !== null) === null) return null;
                continue;
            }
            let frame = run.stack.edit();
            const frameNode = frame.node;
            if (frame.waiting()) {
                if (request === null) throw new Error("Unrequested continuation");
                const error = frame.pendingFailure();
                if (error !== null) {
                    if (frame.pendingConstruction(run.calls)) {
                        if (frame.invocation === null) throw new Error("Missing construction storage");
                        const receiver = run.calls.edit(frame.invocation.id).takeReceiver();
                        const child = release(syntax, run.calls, composite(receiver), frame.node, frame.site, frame.active, reports);
                        if (reports.stopped()) return null;
                        if (child !== null) {
                            run.stack.schedule(move(child));
                            continue;
                        }
                    }
                    const task = drain(syntax, run.calls, run.temporaries, frame, reports);
                    if (reports.stopped()) return null;
                    if (task !== null) {
                        run.stack.schedule(move(task));
                        continue;
                    }
                    const completed = run.stack.pop(run.calls);
                    if (!propagate(syntax, headers.editTypes(), request, completed.node, run.stack, run.calls,
                        temporaryCount(run.temporaries), error, reports)) return null;
                    continue;
                }
                const value = frame.resume(run.calls, syntax, builder);
                if (!deliver(this, syntax, headers, builder, reports, run, value, request)) return null;
                if (run.stack.count() === 0) return run.result;
                continue;
            }
            const supply = request === null || !frame.enabled ? null : builder.output.instances.interfaces.supply(frame.node);
            if (request !== null && supply !== null && !linkInterface(syntax, headers, builder, frame.specialization, supply, reports)) {
                return builder.preparation.pending() ? run.suspend(this.initializers || this.owner !== null, builder, reports) : null;
            }
            const action = builder.decision(frame.node);
            if (!frame.role.same(action.kind)) throw new Error("Changed operation during evaluation");
            let child = frame.input(syntax, builder, action, request !== null, this.initializers);
            let selected: InputMode | null = null;
            if (action.kind.same(actFixedArrayZero) || action.kind.same(actFixedArrayElements)) {
                if (frame.first === null) {
                    const type = frame.specialization === null ? action.type : builder.output.instances.request(frame.specialization).type(headers.types(), action.type);
                    const array = createArray(headers.types(), type, action.kind.same(actFixedArrayZero), frame.site, reports);
                    if (array === null) return null;
                    frame.first = composite(run.calls.products.add(move(array)));
                }
                if (child !== null && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            }
            if (action.kind.same(actInitializeField) && child !== null && frame.next === 1) {
                const target = builder.decision(legacyUngroup(syntax, syntax.child(frame.node, 0)));
                if (!target.kind.same(actFieldPlace)) throw new Error("Missing initialized field");
                if (!builder.output.ops.field.get(target).installation.value()) selected = bindingInput;
            }
            if (action.kind.same(actFunctionValue) || action.kind.same(actClosure)) {
                if (request === null) throw new Error("Unexpected callable during scalar inquiry");
                if (!prepareCallable(syntax, builder, headers.types(), run.calls, frame, reports)) {
                    if (reports.stopped()) return null;
                    return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
                }
            }
            if (action.kind.same(actConstruct) && (frame.invocation === null
                ? frame.first === null : !run.calls.at(frame.invocation.id).hasReceiver())) {
                if (request === null) throw new Error("Construction outside required evaluation");
                const type = frame.specialization === null ? action.type : builder.output.instances.request(frame.specialization).type(headers.types(), action.type);
                if (this.layouts === null) this.layouts = new Layouts();
                const receiver = this.layouts.create(builder.bindings, headers, type, frame.site, reports);
                if (receiver === null) return null;
                const id = run.calls.products.add(move(receiver));
                if (frame.invocation === null) frame.first = composite(id);
                else run.calls.edit(frame.invocation.id).installReceiver(direct(composite(id)));
            }
            if (frame.invocation !== null) {
                const signature = selectedSignature(builder.output.ops, action);
                if (request === null || signature === null) throw new Error("Unexpected runtime call");
                const binding = headers.types().resultBinding(signature);
                frame.invocation.loan = !action.kind.same(actConstruct) && !binding.access.value();
                if (child !== null) {
                    const first = legacyFirstArgument(syntax, frame.node);
                    const passing = frame.next < first ? null : headers.types().parameterAccess(signature, frame.next - first);
                    if ((passing !== null && passing.owned())
                        || (passing === null && action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.takesReceiver())) {
                        selected = ownerInput;
                    } else if (passing !== null && passing.mutable()) {
                        const actual = legacyUngroup(syntax, child);
                        const place = builder.decision(actual);
                        if (frame.environment !== null && run.calls.at(frame.environment).captures === null
                            && (place.kind.same(actLocalRead) || place.kind.same(actParameterRead)
                            || place.kind.same(actReceiver))) {
                            const input = reports.induced(syntax.span(child), frame.site);
                            if (!reports.admitOperation(input) || !reports.admitEvaluation(input, frame.active, scalarBytes)) return null;
                            const address = run.calls.at(frame.environment).address(builder.output.ops, place);
                            run.calls.edit(frame.invocation.id).argument(indirect(address));
                            frame.next += 1;
                            continue;
                        }
                        selected = mutableInput;
                    } else if (passing !== null && passing.read() && binding.count() !== 0) selected = readInput;
                    else if (passing === null && action.kind.same(actMethodCall) && !builder.output.ops.methodCall.get(action).target.takesReceiver()
                        && (builder.output.ops.methodCall.get(action).target.mutatesReceiver() || binding.count() !== 0)) selected = readInput;
                    if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                } else if (frame.callable !== null && legacyKind(syntax, frame.callable.site).same(formArrow)) {
                    const arrow = frame.callable.site;
                    if (!frame.running) {
                        run.calls.edit(frame.invocation.id).specialization = frame.callable.creator;
                        if (!frame.invocation.enterArrow(run.calls, syntax, arrow, frame.callable.environment, frame.site, reports)) return null;
                        if (!frame.commit(run.temporaries, reports)) return null;
                        frame.running = true;
                    }
                    if (frame.invocation === null) throw new Error("Missing running invocation");
                    child = frame.invocation.next(run.calls, syntax, builder, legacyArrowBody(syntax, arrow), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                } else {
                    const linked = frame.witness !== null && action.kind.same(actMethodCall)
                        ? builder.output.instances.interfaces.table(frame.witness).implementation(builder.output.ops.methodCall.get(action).target.declaration)
                        : builder.output.instances.target(frame.specialization, frame.node);
                    const indirect = frame.callable === null ? null : builder.decision(frame.callable.site);
                    const target = linked !== null ? linked.declaration
                        : indirect !== null && indirect.kind.same(actFunctionValue) ? builder.output.ops.named.get(indirect).declaration : sourceDeclaration(builder.output.ops, action);
                    if (target === null) throw new Error("Missing call destination");
                    const body = builder.checkedBody(target);
                    if (body === null) {
                        builder.preparation.need(syntax, target, frame.node, reports, null);
                        return run.suspend(this.initializers || this.owner !== null, builder, reports);
                    }
                    if (!frame.running && legacyIsTemplate(syntax, target.position)) {
                        const actuals = indirect !== null && indirect.kind.same(actFunctionValue) ? builder.output.ops.named.get(indirect).actuals
                            : action.kind.same(actConstruct) ? null : selectedTypeArguments(builder.output.ops, action);
                        const receiver = action.kind.same(actConstruct) ? action.type
                            : action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.access !== null ? builder.decision(builder.output.ops.methodCall.get(action).target.base).type : null;
                        const argumentCount: uint32 = actuals === null ? 0 : actuals.count;
                        if (!reports.admitWork(chargeSpecialization, argumentCount + 1, syntax.span(frame.node))) return null;
                        let instance: InstanceId | null;
                        if (linked !== null) instance = linked.specialization;
                        else {
                            if (frame.specialization !== null) throw new Error("Missing closed call destination");
                            const key = headers.types().sequence(actuals, receiver);
                            instance = key === null ? null : builder.output.instances.find(target, key);
                        }
                        const state = builder.output.instances.state(instance);
                        if (state.same(activeExpansion)) return failure(syntax, request, frameNode, run.stack, issueCONST02, reports);
                        if (state.same(failedExpansion)) return null;
                        if (state.same(queuedExpansion)) {
                            builder.preparation.requireApplication(new Application(target, receiver, actuals, signature, frame.node, instance));
                            return run.suspend(this.initializers || this.owner !== null, builder, reports);
                        }
                        run.calls.edit(frame.invocation.id).specialization = instance;
                    }
                    if (!frame.running && !frame.commit(run.temporaries, reports)) return null;
                    frame.running = true;
                    if (frame.invocation === null) throw new Error("Missing running invocation");
                    child = frame.invocation.next(run.calls, syntax, builder, body.body(), frame.site, frame.active, reports);
                    if (reports.stopped()) return null;
                }
                if (child === null) {
                    if (frame.invocation === null) throw new Error("Missing completed invocation");
                    if (frame.invocation.release !== null) {
                        const active = liveDepth(frame);
                        const task = leave(syntax, run.calls, frame.site, active, frame.invocation, reports);
                        if (reports.stopped()) return null;
                        if (task !== null) run.stack.schedule(move(task));
                        continue;
                    }
                    const escaped = frame.invocation.takeFailure();
                    if (escaped !== null) {
                        const site = frame.node;
                        if (!propagate(syntax, headers.editTypes(), request, site, run.stack, run.calls, temporaryCount(run.temporaries), escaped, reports)) return null;
                        continue;
                    }
                }
            }
            if (child !== null) {
                if (action.kind.same(actConstantRead) && frame.executeNext() && !builder.preparation.typed(builder.output.ops.constantRead.get(action).declaration)) {
                    const target = builder.output.ops.constantRead.get(action).declaration;
                    const trail = builder.preparation.typing(target) ? executionTrail(syntax, run.stack, frameNode, reports) : null;
                    if (reports.stopped()) return null;
                    builder.preparation.needType(syntax, target, frameNode, reports, move(trail));
                    return run.suspend(this.initializers || this.owner !== null, builder, reports);
                }
                const input = frame.inputSite(syntax, child, reports);
                if (!reports.admitOperation(input)) return null;
                const enabled = frame.executeNext();
                if (!frame.running) frame.next += 1;
                const environment = frame.inputCall();
                const staticInput = frame.staticInput || (environment === null
                    && (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)));
                if (request !== null && !enabled && !staticInput) continue;
                const mode = selected ?? frame.delivery(builder.output.ops, action);
                const slot = environment === null ? this.index.lookup(child.position, answer) : null;
                if (slot !== null) {
                    const fact = rowAt(this.values, slot);
                    if (request !== null && (fact.dynamic() || (enabled && fact.failed))) {
                        return failure(syntax, request, child, run.stack, issueCONST03, reports);
                    }
                    if (fact.dynamic()) {
                        const delayed = this.index.lookup(child.position, deferred) !== null;
                        return this.dynamic(run.stack, run.calls, builder.preparation.trial(), delayed);
                    }
                    if (enabled && fact.failed) frame.failInput();
                    else frame.take(run.calls, enabled && fact.value !== null ? runtime(fact.value) : null, null, mode);
                    continue;
                }
                if (!enabled && this.index.lookup(child.position, eligibleOnly) !== null) continue;
                if (request !== null && action.kind.same(actConstantRead)) {
                    const declaration = builder.output.ops.constantRead.get(action).declaration;
                    const pending = this.index.insert(child.position, requester, request.position);
                    if (pending !== null) {
                        if (pending === request.position) return failure(syntax, request, frameNode, run.stack, issueCONST02, reports);
                        if (builder.preparation.active(declaration)) {
                            const execution = executionTrail(syntax, run.stack, frameNode, reports);
                            if (execution === null) return null;
                            builder.preparation.need(syntax, declaration, frameNode, reports, move(execution));
                        }
                        return null;
                    }
                    builder.preparation.follow(declaration);
                }
                const inputAction = builder.decision(child);
                const specialization = environment === null ? this.owner : run.calls.at(environment).specialization;
                if (request !== null && inputAction.kind.same(actComptime) && builder.output.ops.comptime.get(inputAction).ready(instanceKey(specialization)) === null) {
                    if (this.index.insert(child.position, attempted, request.position) !== null) return null;
                }
                if (!eligible(builder.output.ops, syntax, headers.types(), inputAction, request !== null && !staticInput, environment !== null, builder.output.instances, specialization)) {
                    return request === null ? this.dynamic(run.stack, run.calls, builder.preparation.trial(), false) : failure(syntax, request, child, run.stack, issueCONST03, reports);
                }
                const active = liveDepth(frame);
                if (enabled) {
                    if (!reports.admitEvaluation(input, active, frameBytes)) return null;
                } else if (!reports.admitFrame(input, active, frameBytes)) return null;
                const start = frame.running || frame.role.same(actConstantRead) || frame.role.same(actComptime)
                    ? temporaryCount(run.temporaries) : null;
                const next = new Frame(builder.output.ops, run.calls, child, inputAction, enabled, input, staticInput, active + 1, environment,
                    specialization, mode, start);
                run.stack.push(move(next));
                if (environment !== null && run.calls.at(environment).captures !== null
                    && !captured(syntax, builder, run.stack, run.calls, reports)) return null;
                continue;
            }
            if (frame.enabled && action.kind.same(actConstantRead) && !this.initializers
                && builder.preparation.current() !== null && builder.action(builder.output.ops.constantRead.get(action).definition) === null) {
                const declaration = builder.output.ops.constantRead.get(action).declaration;
                if (truth && builder.preparation.active(declaration)) return dynamicFact;
                builder.preparation.need(syntax, declaration, frame.node, reports, null);
                return run.suspend(this.initializers || this.owner !== null, builder, reports);
            }
            if ((action.kind.same(actBindLocal) || action.kind.same(actDeclareLocal))
                && !reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
            if (frame.enabled && (action.kind.same(actConvert) || action.kind.same(actArithmetic) || action.kind.same(actCompound))
                && !frame.faulted() && !reports.admitEvaluationBytes(frame.site, scratchBytes)) return null;
            let value = frame.complete(run.calls, syntax, builder, headers.types(), this.calculation, reports);
            const fault = this.calculation.takeFault();
            if (reports.stopped()) return null;
            let failed = frame.faulted();
            if (fault === null && value === null && frame.needsValue()) {
                if (action.kind.same(actConstantRead) && this.initializers) {
                    const initializer = legacyConstantValue(syntax, builder.output.ops.constantRead.get(action).definition);
                    const slot = this.index.lookup(initializer.position, answer);
                    if (slot !== null) {
                        const fact = rowAt(this.values, slot);
                        value = fact.value === null ? null : runtime(fact.value);
                        failed = fact.failed;
                    }
                }
                if (value === null && !failed) {
                    if (request === null) return this.dynamic(run.stack, run.calls, builder.preparation.trial(), false);
                    if (action.kind.same(actConstantRead)) return null;
                    return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
                }
            }
            if (fault !== null) {
                if (request !== null) {
                    if (frame.staticInput) return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
                    if ((fault.same(faultShiftRange) || fault.same(faultBounds)) && frame.environment === null
                        && (this.initializers || this.owner !== null)) {
                        const input = syntax.child(frame.node, 1);
                        const active = liveDepth(frame);
                        const trail = reports.suspendEvaluation(active);
                        const fact = this.operand(syntax, builder, headers, input, reports);
                        reports.resumeEvaluation(active, trail);
                        if (fact === null || fact.value !== null) return null;
                    }
                    const site = frame.node;
                    if (!propagateFault(syntax, headers.editTypes(), request, site, run.stack, run.calls, temporaryCount(run.temporaries), fault, reports)) return null;
                    continue;
                }
                failed = true;
            }
            if (failed) {
                if (request !== null) return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
                const finished = run.stack.pop(run.calls);
                if (run.stack.count() === 0) return failedFact;
                let parent = run.stack.edit();
                if (parent.role.same(actConstantRead) || parent.role.same(actLocalRead) || parent.role.same(actLocalCopy)) {
                    this.remember(finished.node, failedFact);
                }
                parent.failInput();
                continue;
            }
            if (value === null && frame.enabled && frame.environment === null && request !== null) {
                return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
            }
            if (request !== null && value !== null && action.kind.same(actComptime)
                && builder.output.ops.comptime.get(action).ready(instanceKey(frame.specialization)) === null) {
                const published = publishValue(run.calls.products, builder.output.constants, value, frame.site, frame.active, reports);
                if (published === null) {
                    return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
                }
                if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                builder.resolveComptime(frame.node, frame.specialization, published);
                value = runtime(published);
            }
            if (request !== null && value !== null && frame.copies(builder.output.ops, action)) {
                value = duplicateValue(run.calls.products, builder.output.constants, value, frame.site, frame.active, reports);
                if (value === null) return failure(syntax, request, frameNode, run.stack, issueCONST03, reports);
            }
            const id = supply === null ? null : builder.output.instances.interfaces.witness(frame.specialization, frame.node);
            if (id !== null && value !== null && !absent(value)) {
                const witness = builder.output.instances.interfaces.table(id);
                const payload = aggregate(value);
                if (payload === null || payload.type.position !== witness.source.position) throw new Error("Crossed interface delivery");
                if (!reports.admitEvaluationBytes(frame.site, frame.cell === null ? 16 : 32)) return null;
                const delivery = new InterfaceValue(witness.destination, payload, id);
                value = interfaceValue(delivery);
                if (frame.cell !== null) frame.cell = Location.interfaceView(delivery);
            }
            if (frame.role.same(actFixedArrayElements) && !frame.commit(run.temporaries, reports)) return null;
            if (frame.replacement()) {
                if (value === null) throw new Error("Missing replacement value");
                const slot = builder.releaseAt(frame.node, frame.specialization);
                if (slot !== null && (slot.role.overwrite() || slot.role.installation())) {
                    if (slot.role.installation() && !reports.admitEvaluationBytes(frame.site, 4)) return null;
                    const old = frame.prior(run.calls, syntax, builder);
                    if (old !== null) {
                        const child = release(syntax, run.calls, old, slot.source, frame.site, frame.active, reports);
                        if (reports.stopped()) return null;
                        if (child !== null) {
                            if (!reports.admitEvaluationBytes(frame.site, scalarBytes)) return null;
                            frame.deferWrite(value);
                            run.stack.schedule(move(child));
                            continue;
                        }
                    }
                }
                value = frame.update(run.calls, syntax, builder, value);
            }
            if (request !== null && value !== null && frame.needsRelease(builder, value)) {
                if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
                if (run.temporaries === null) run.temporaries = createList<Temporary>();
                frame.forwarded = rowCount(run.temporaries);
                appendRow(run.temporaries, new Temporary(frame.node, value));
            }
            if (!deliver(this, syntax, headers, builder, reports, run, value, request)) return null;
            if (run.stack.count() === 0) return run.result;
        }
        throw new Error("Empty scalar request");
    }

    unavailable(this: mut<ScalarFacts>, node: NodeId): void {
        this.index.insert(node.position, requester, node.position);
    }

    request(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): boolean {
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(syntax.child(node, 0)), 0));
        if (!reports.admitOperation(site)) return false;
        const action = builder.action(node);
        if (action === null || !action.kind.same(actComptime)) throw new Error("Expected explicit request");
        if (builder.output.ops.comptime.get(action).ready(instanceKey(this.owner)) !== null) return true;
        if (this.index.lookup(node.position, attempted) !== null && !this.resuming(node)) return false;
        return this.read(syntax, builder, headers, node, reports, node, site, false) !== null;
    }

    require(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, definition: NodeId,
        reports: mut<Reports>): ConstantValue | null {
        const node = legacyConstantValue(syntax, definition);
        const request = legacyDefinitionName(syntax, definition);
        const site = reports.induced(syntax.span(node), new EvaluationSite(syntax.span(request), 0));
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.position, answer);
        if (prior === null && this.index.lookup(node.position, requester) !== null && !this.resuming(node)) return null;
        const fact = prior === null ? this.read(syntax, builder, headers, node, reports, request, site, false)
            : rowAt(this.values, prior);
        if (fact === null) return null;
        if (fact.value === null) throw new Error("Unresolved mandatory value");
        if (!reports.admitEvaluationBytes(site, scalarBytes)) return null;
        return fact.value;
    }

    truth(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): BranchOutcome | null {
        const answer = this.query(syntax, builder, headers, node, reports, true);
        if (answer === null) return null;
        if (answer.value === null) return eitherArm;
        const test = answer.value.booleanValue();
        return test === null ? eitherArm : test ? thenOnly : elseOnly;
    }

    operand(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): Operand | null {
        return this.query(syntax, builder, headers, node, reports, false);
    }

    private query(this: mut<ScalarFacts>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>, truth: boolean): Operand | null {
        const site = new EvaluationSite(syntax.span(node), 0);
        if (!reports.admitOperation(site)) return null;
        const prior = this.index.lookup(node.position, answer);
        if (prior !== null) {
            if (builder.preparation.trial() && this.index.lookup(node.position, deferred) !== null) this.pendingTest = true;
            return operandOf(rowAt(this.values, prior));
        }
        const fact = this.read(syntax, builder, headers, node, reports, null, site, truth);
        if (fact === null) {
            if (!reports.stopped() && !builder.preparation.pending() && !reports.hasErrors()) throw new Error("Unresolved constant");
            return null;
        }
        if (!truth || !fact.dynamic()) this.remember(node, fact);
        return operandOf(fact);
    }
}
