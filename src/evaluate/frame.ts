import { kindAbsence, kindBoolean, kindError, kindString, kindUnion, numeric } from "../model/type-kinds.js";
import { actAbsence, actAndThen, actArithmetic, actBindLocal, actCheckOverflow, actClosure, actCoalesce, actCompound,
    actComptime, actConditional, actConditionalFieldWrite, actConditionalLocalWrite, actConditionalParameterWrite,
    actConstantRead, actConstruct, actConvert, actDeclareLocal, actDiscard, actEqual, actExplicitCopy,
    actExplicitMove, actFalse, actFieldCopy, actFieldPlace, actFieldRead, actFinFrom, actFixedArrayElements,
    actFixedArrayZero, actFunctionValue, actGroup, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField,
    actInitializeLocal, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalPlace, actLocalRead,
    actMethodCall, actModuleConstant, actMoveClosure, actNot, actNotEqual, actNumeric, actOperatorCall,
    actOperatorUpdate, actOrElse, actParameterCopy, actParameterPlace, actParameterRead, actReceiver, actReceiverCopy,
    actReplaceField, actReplaceIndex, actReplaceLocal, actReplaceParameter, actResourceBuild, actSourceCall,
    actStaticRead, actString, actTrue, actTypeTest, actValueCall, type ActionKind } from "../check/action-kinds.js";
import { formConst } from "../syntax/forms.js";
import type { Instances } from "../check/instances.js";
import { fromIndex } from "./collections.js";
import { Activation } from "./execute.js";
import type { Calls } from "./slots.js";
import type { CapturePlan } from "../check/environment.js";
import type { BodyBuilder } from "../check/contexts.js";
import { type Action, type Actions, type LocalAction } from "../check/operations.js";
import { instanceKey, type InstanceId, type NodeId, type TypeId, type WitnessId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { comparison, faultThrow } from "../model/operators.js";
import { EvaluationSite } from "../model/limits.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { editRow, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Calculation } from "../types/arithmetic.js";
import { type Types } from "../types/formation.js";
import type { NumericBits } from "../platform/bits.js";
import { LanguageError, Location, absent, aggregate, callable, callableValue, composite, constantFin,
    constantText, constantValue, direct, errorValue, indirect, logical, numericValue, runtime, scalar,
    scalarConstant, textValue, thrownError, type Aggregate, type CallId, type Callable, type RuntimeValue, view } from "../types/value.js";

export class InputMode implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 6) throw new Error("Unknown evaluation input");
        this.code = code;
    }

    owning(): boolean { return this.code === 1; }
    needsCell(): boolean { return this.code >= 2; }
    location(): boolean { return this.code >= 3; }
    argument(): boolean { return this.code === 4 || this.code === 5; }
    exclusive(): boolean { return this.code === 5; }
    installation(): boolean { return this.code === 6; }

    forwarded(): InputMode { return this.location() ? locationInput : this; }
}

export const valueInput = new InputMode(0);
export const ownerInput = new InputMode(1);
const projectionInput = new InputMode(2);
const locationInput = new InputMode(3);
export const readInput = new InputMode(4);
export const mutableInput = new InputMode(5);
export const bindingInput = new InputMode(6);

function number(value: RuntimeValue): NumericBits {
    const item = scalar(value);
    if (item === null || !item.kind.numeric()) throw new Error("Expected numeric operand");
    return item.bits;
}

function equal(calls: Calls, types: Types, first: Action, left: RuntimeValue, right: RuntimeValue, calculation: mut<Calculation>): boolean {
    if (absent(left)) return absent(right);
    const test = logical(left);
    if (test !== null) {
        const other = logical(right);
        return other !== null && test === other;
    }
    if (absent(right) || logical(right) !== null) return false;
    const item = constantValue(left);
    const text = item === null ? null : constantText(item);
    if (text !== null) {
        const peer = constantValue(right);
        const other = peer === null ? null : constantText(peer);
        return other !== null && text === other;
    }
    const a = aggregate(left);
    const b = aggregate(right);
    if (a !== null && !a.array && b !== null && !b.array) return calls.products.at(a).sameIdentity(calls.products.at(b));
    const domain = numeric(types.kind(first.type));
    if (domain === null) throw new Error("Wrong equality operands");
    return calculation.equal(number(left), number(right), domain);
}

function matches(types: Types, matched: TypeId, value: RuntimeValue, site: EvaluationSite, reports: mut<Reports>): boolean | null {
    const actual = types.valueType(value);
    if (!types.kind(matched).same(kindUnion)) return matched.index() === actual.index();
    for (let index: uint32 = 0; index < types.alternativeCount(matched); index += 1) {
        if (!reports.admitOperation(site)) return null;
        if (types.alternative(matched, index).index() === actual.index()) return true;
    }
    return false;
}

export const scalarBytes: uint32 = 16;
export const frameBytes: uint32 = 16 + 3 * scalarBytes;
export const scratchBytes: uint32 = 8 * scalarBytes;

export class Temporary {
    readonly source: NodeId;
    value: RuntimeValue | null;
    prepared: uint32 | null;

    constructor(source: NodeId, value: RuntimeValue) {
        this.prepared = null;
        this.source = source;
        this.value = value;
    }
}

export function temporaryCount(rows: List<Temporary> | null): uint32 {
    return rows === null ? 0 : rowCount(rows);
}

class Resume implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown cleanup continuation");
        this.code = code;
    }

    replacing(): boolean { return this.code === 1; }
    escaping(): boolean { return this.code === 2; }
}

const deliverResult = new Resume(0);
const installValue = new Resume(1);
const escapeFailure = new Resume(2);

export class Frame {
    private readonly cleanupStart: uint32 | null;
    private prepared: uint32 | null;
    forwarded: uint32 | null;
    private continuation: Resume | null;
    readonly site: EvaluationSite;
    readonly node: NodeId;
    readonly role: ActionKind;
    readonly enabled: boolean;
    readonly staticInput: boolean;
    readonly active: uint32;
    readonly specialization: InstanceId | null;
    readonly environment: CallId | null;
    invocation: Activation | null;
    private referent: Location | null;
    cell: Location | null;
    captured: Location | null;
    callable: Callable | null;
    witness: WitnessId | null;
    readonly demand: InputMode;
    running: boolean;
    next: uint32;
    first: RuntimeValue | null;
    private later: RuntimeValue | null;
    private failedInput: boolean;

    constructor(ops: Actions, calls: mut<Calls>, node: NodeId, action: Action, enabled: boolean, site: EvaluationSite, staticInput: boolean,
        active: uint32, environment: CallId | null, specialization: InstanceId | null, demand: InputMode,
        cleanupStart: uint32 | null) {
        this.cleanupStart = cleanupStart;
        this.prepared = null;
        this.forwarded = null;
        this.continuation = null;
        this.referent = null;
        this.cell = null;
        this.captured = null;
        this.callable = null;
        this.witness = null;
        this.demand = demand;
        this.running = false;
        this.failedInput = false;
        this.first = null;
        this.later = null;
        this.specialization = specialization;
        this.active = active;
        this.environment = environment;
        this.invocation = action.kind.same(actSourceCall) || action.kind.same(actValueCall) || action.kind.same(actMethodCall) || action.kind.same(actOperatorCall)
            || action.kind.same(actOperatorUpdate) || (action.kind.same(actConstruct) && ops.construction.get(action).initializer !== null) ? new Activation(calls) : null;
        this.site = site;
        this.node = node;
        this.role = action.kind;
        this.enabled = enabled;
        this.staticInput = staticInput;
        this.next = action.kind.same(actSourceCall) || action.kind.same(actConstruct) || action.kind.same(actResourceBuild) || action.kind.same(actMoveClosure)
            || (action.kind.same(actMethodCall) && ops.methodCall.get(action).target.access === null)
            || action.kind.same(actTypeTest) || action.kind.same(actInitializeLocal)
            || action.kind.same(actFixedArrayElements) || action.kind.same(actFixedArrayZero) || action.kind.same(actFinFrom)
            || action.kind.same(actConditionalParameterWrite) || action.kind.same(actInitializeParameter)
            || action.kind.same(actReplaceLocal) || action.kind.same(actConditionalLocalWrite) || action.kind.same(actReplaceParameter)
            || action.kind.same(actComptime) || action.kind.same(actConvert) || action.kind.same(actExplicitCopy) || action.kind.same(actExplicitMove)
            || action.kind.same(actCheckOverflow) ? 1 : 0;
    }

    private wait(this: mut<Frame>, continuation: Resume, value: owned<RuntimeValue | null>): void {
        if (this.continuation !== null) throw new Error("Unconsumed cleanup continuation");
        this.first = value;
        this.later = null;
        this.continuation = continuation;
    }

    deferResult(this: mut<Frame>, value: owned<RuntimeValue | null>): void { this.wait(deliverResult, value); }
    deferWrite(this: mut<Frame>, value: owned<RuntimeValue>): void { this.wait(installValue, value); }
    deferFailure(this: mut<Frame>, error: owned<LanguageError>): void { this.wait(escapeFailure, errorValue(error)); }
    waiting(): boolean { return this.continuation !== null; }

    pendingFailure(): LanguageError | null {
        if (this.continuation === null || !this.continuation.escaping()) return null;
        return thrownError(this.first);
    }

    resume(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder): RuntimeValue | null {
        if (this.continuation === null || this.continuation.escaping()) throw new Error("Expected pending delivery");
        const replace = this.continuation.replacing();
        this.continuation = null;
        const value = this.first;
        this.first = null;
        if (!replace) return value;
        if (value === null) throw new Error("Missing replacement");
        return this.update(calls, syntax, builder, value);
    }

    inputCall(): CallId | null {
        if (!this.running) return this.role.same(actConstantRead) ? null : this.environment;
        if (this.invocation === null) throw new Error("Missing active call storage");
        return this.invocation.id;
    }

    inputSite(syntax: Syntax, node: NodeId, reports: mut<Reports>): EvaluationSite {
        const span = syntax.span(node);
        return this.invocation !== null || this.role.same(actConstantRead) || this.role.same(actLocalRead) || this.role.same(actLocalCopy)
            ? reports.induced(span, this.site) : new EvaluationSite(span, this.site.depth);
    }

    hasTemporaries(count: uint32): boolean {
        if (this.cleanupStart === null) return false;
        if (count < this.cleanupStart) throw new Error("Crossed temporary boundary");
        return count > this.cleanupStart;
    }

    handoff(this: mut<Frame>, rows: mut<List<Temporary>>, position: uint32): void {
        const kind = this.role;
        if (!this.running && (kind.same(actGroup) || kind.same(actCoalesce) || kind.same(actConditional))
            && this.cleanupStart === null) {
            this.forwarded = position;
            return;
        }
        let receipt = editRow(rows, position);
        if (receipt.value === null) throw new Error("Consumed temporary");
        if (!this.running && (this.invocation !== null || kind.same(actFixedArrayElements))) {
            receipt.prepared = this.prepared;
            this.prepared = position;
        } else receipt.value = null;
    }

    commit(this: mut<Frame>, rows: mut<List<Temporary> | null>, reports: mut<Reports>): boolean {
        while (this.prepared !== null) {
            if (rows === null) throw new Error("Missing prepared operands");
            if (!reports.admitOperation(this.site)) return false;
            let receipt = editRow(rows, this.prepared);
            receipt.value = null;
            this.prepared = receipt.prepared;
        }
        return true;
    }

    needsRelease(builder: BodyBuilder, value: RuntimeValue): boolean {
        if (this.forwarded !== null || (callable(value) === null && view(value) === null && aggregate(value) === null)) return false;
        if (this.cleanupStart !== null && this.demand.owning()) return false;
        const release = builder.releaseAt(this.node, this.specialization);
        return release !== null && release.role.temporary();
    }

    input(this: mut<Frame>, syntax: Syntax, builder: BodyBuilder, action: Action, required: boolean, initializers: boolean): NodeId | null {
        if (this.captured !== null || action.kind.same(actFunctionValue)) return null;
        if (action.kind.same(actClosure)) {
            const plan: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
            return this.environment === null && plan !== null && this.next < plan.count() ? plan.at(this.next).site : null;
        }
        if (action.kind.same(actMethodCall) && this.next === 0) return builder.output.ops.methodCall.get(action).target.base;
        if ((action.kind.same(actSourceCall) || action.kind.same(actMethodCall) || action.kind.same(actTypeTest) || action.kind.same(actFinFrom))
            && this.next === 1) this.next = syntax.firstArgument(this.node);
        if (action.kind.same(actFieldRead) || action.kind.same(actFieldPlace) || action.kind.same(actFieldCopy)) {
            return this.next === 0 ? syntax.child(this.node, 0) : null;
        }
        if (action.kind.same(actDeclareLocal)) return null;
        if (action.kind.same(actBindLocal) && this.next === 0) this.next = syntax.childCount(this.node) - 1;
        if (action.kind.same(actComptime) && ((!required && !builder.preparation.trial())
            || builder.output.ops.comptime.get(action).ready(instanceKey(this.specialization)) !== null)) return null;
        if (action.kind.same(actConstantRead)) {
            const definition = builder.output.ops.constantRead.get(action).definition;
            return required && initializers && this.next === 0 && builder.action(definition) === null ? syntax.constantValue(definition) : null;
        }
        if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) {
            if (this.environment !== null) return null;
            const local = builder.output.ops.local.get(action).local;
            return this.next === 0 ? syntax.child(local, syntax.childCount(local) - 1) : null;
        }
        return this.next < syntax.childCount(this.node) ? syntax.child(this.node, this.next) : null;
    }

    delivery(ops: Actions, action: Action): InputMode {
        if (this.running) {
            if (this.invocation === null || !this.invocation.returning()) return valueInput;
            return this.invocation.loan ? locationInput : ownerInput;
        }
        if (action.kind.same(actBindLocal)) return ops.local.get(action).access.value() ? ownerInput : locationInput;
        if (action.kind.same(actInitializeLocal) || action.kind.same(actConditionalLocalWrite)
            || action.kind.same(actReplaceLocal) || action.kind.same(actInitializeParameter)
            || action.kind.same(actConditionalParameterWrite) || action.kind.same(actReplaceParameter)
            || action.kind.same(actFixedArrayElements)) {
            return ownerInput;
        }
        if (action.kind.same(actConditional)) return this.next > 1 ? this.demand.forwarded() : valueInput;
        if (action.kind.same(actCoalesce) || action.kind.same(actGroup)) return this.demand.forwarded();
        if (action.kind.same(actExplicitMove)) return projectionInput;
        if (action.kind.same(actReplaceIndex) || action.kind.same(actInitializeField)
            || action.kind.same(actConditionalFieldWrite) || action.kind.same(actReplaceField)) {
            return this.next === 1 ? projectionInput : ownerInput;
        }
        if (action.kind.same(actOperatorUpdate) || action.kind.same(actCompound)) return this.next === 1 ? projectionInput : valueInput;
        return valueInput;
    }

    take(this: mut<Frame>, calls: mut<Calls>, value: owned<RuntimeValue | null>, cell: owned<Location | null>, mode: InputMode): void {
        if (mode.installation()) {
            if (cell === null || !this.role.same(actInitializeField)) throw new Error("Missing checked field origin");
            this.referent = cell;
        }
        else if (!this.running && mode.needsCell()
            && (!mode.argument() || (this.role.same(actOperatorUpdate) && this.next === 1))) this.cell = cell;
        if (this.role.same(actFixedArrayElements)) {
            const array = aggregate(this.first);
            if (array === null || !array.array || value === null) throw new Error("Unresolved array element");
            calls.products.edit(array).append(direct(value));
            return;
        }
        if (this.invocation !== null) {
            if (this.running) this.invocation.receive(value, cell);
            else if (this.role.same(actValueCall) && this.next === 1) {
                const fn = callable(value);
                if (fn === null) throw new Error("Missing callable value");
                this.callable = fn;
            } else if (this.role.same(actMethodCall) && this.next === 1) {
                const contract = view(value);
                if (contract !== null) {
                    this.witness = contract.witness;
                    calls.edit(this.invocation.id).installReceiver(direct(composite(contract.payload)));
                } else {
                    if (value === null || aggregate(value) === null) throw new Error("Missing instance receiver");
                    calls.edit(this.invocation.id).installReceiver(mode.argument() && cell !== null ? indirect(cell) : direct(value));
                }
            } else {
                if (value === null || (mode.exclusive() && cell === null)) throw new Error("Missing selected argument");
                calls.edit(this.invocation.id).argument(mode.argument() && cell !== null ? indirect(cell) : direct(value));
            }
            return;
        }
        if (this.next === 1) this.first = value;
        else if (value !== null) this.later = value;
    }

    takeCapture(this: mut<Frame>): RuntimeValue {
        if (!this.role.same(actClosure) || this.next === 0) throw new Error("Expected static capture");
        const value = this.next === 1 ? this.first : this.later;
        if (value === null) throw new Error("Missing static capture");
        if (this.next === 1) this.first = null;
        else this.later = null;
        return value;
    }

    failInput(this: mut<Frame>): void {
        if (this.invocation !== null || this.role.same(actFixedArrayElements)) throw new Error("Fault in required input");
        this.failedInput = true;
    }

    faulted(): boolean { return this.failedInput; }

    needsValue(): boolean {
        return this.enabled && !this.failedInput && (this.role.same(actStaticRead) || this.role.same(actConstantRead)
            || this.role.same(actComptime));
    }

    executeNext(): boolean {
        if (!this.enabled || this.failedInput) return false;
        if (this.next === 0) return true;
        if (this.role.same(actCoalesce)) return absent(this.first);
        if (this.role.same(actAndThen) || this.role.same(actOrElse) || this.role.same(actConditional)) {
            const test = logical(this.first);
            if (test === null) return false;
            if (this.role.same(actConditional)) return test === (this.next === 1);
            return this.role.same(actAndThen) ? test : !test;
        }
        return true;
    }

    update(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, value: owned<RuntimeValue>): null {
        if (this.environment === null) throw new Error("Missing update activation");
        const action = builder.decision(this.node);
        if (this.cell !== null) {
            const release = action.kind.same(actInitializeField) || action.kind.same(actConditionalFieldWrite)
                ? builder.releaseAt(this.node, this.specialization) : null;
            const install = release !== null && release.role.installation();
            calls.write(this.cell, this.referent === null ? direct(value) : indirect(this.referent), install);
            return null;
        }
        if (action.kind.same(actReplaceLocal) || action.kind.same(actInitializeLocal) || action.kind.same(actConditionalLocalWrite)) {
            calls.assign(this.environment, builder.output.ops.local.get(action).local, value);
            return null;
        }
        if (action.kind.same(actReplaceParameter) || action.kind.same(actInitializeParameter) || action.kind.same(actConditionalParameterWrite)) {
            calls.replace(this.environment, builder.output.ops.parameter.get(action).parameter, value);
            return null;
        }
        const place = builder.decision(syntax.ungroup(syntax.child(this.node, 0)));
        if (place.kind.same(actParameterPlace)) calls.replace(this.environment, builder.output.ops.parameter.get(place).parameter, value);
        else if (place.kind.same(actLocalPlace)) calls.assign(this.environment, builder.output.ops.local.get(place).local, value);
        else throw new Error("Missing update destination");
        return null;
    }

    prior(calls: Calls, syntax: Syntax, builder: BodyBuilder): RuntimeValue | null {
        if (this.cell !== null) return calls.readAt(builder.output.constants, this.cell);
        if (this.environment === null) throw new Error("Missing replacement activation");
        const action = this.role.same(actOperatorUpdate)
            ? builder.decision(syntax.ungroup(syntax.child(this.node, 0))) : builder.decision(this.node);
        return calls.prior(builder.output.ops, builder.output.constants, this.environment, action);
    }

    replacement(): boolean {
        if (this.role.same(actOperatorUpdate) || this.role.same(actInitializeField)
            || this.role.same(actReplaceField) || this.role.same(actConditionalFieldWrite)
            || this.role.same(actReplaceIndex) || this.role.same(actInitializeLocal)
            || this.role.same(actConditionalLocalWrite) || this.role.same(actReplaceLocal)
            || this.role.same(actInitializeParameter) || this.role.same(actConditionalParameterWrite)
            || this.role.same(actReplaceParameter)) {
            return true;
        }
        return false;
    }

    pendingConstruction(calls: Calls): boolean {
        if (!this.role.same(actConstruct) || !this.running) return false;
        if (this.invocation === null) return false;
        return calls.at(this.invocation.id).hasReceiver();
    }

    copies(ops: Actions, action: Action): boolean {
        if (action.kind.same(actMethodCall) || action.kind.same(actSourceCall) || action.kind.same(actOperatorCall)
            || action.kind.same(actOperatorUpdate) || action.kind.same(actValueCall)) return ops.resultCopyOf(action);
        return action.kind.same(actLocalCopy) || action.kind.same(actParameterCopy) || action.kind.same(actExplicitCopy)
            || action.kind.same(actIndexCopy) || action.kind.same(actFieldCopy) || action.kind.same(actReceiverCopy)
            || (action.kind.same(actConstantRead) && ops.constantRead.get(action).owned) || (action.kind.same(actComptime) && this.demand.owning());
    }

    complete(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, types: Types, calculation: mut<Calculation>,
        reports: mut<Reports>): RuntimeValue | null {
        const action = builder.decision(this.node);
        if (!this.enabled || this.failedInput) return null;
        if (this.captured !== null) {
            if (this.demand.needsCell()) this.cell = this.captured;
            return calls.readAt(builder.output.constants, this.captured);
        }
        const left = this.first;
        const right = this.later ?? left;
        if (this.demand.location() && this.environment !== null && (action.kind.same(actParameterRead)
            || action.kind.same(actLocalRead) || action.kind.same(actReceiver))) {
            if (!reports.admitEvaluationBytes(this.site, scalarBytes)) return null;
            this.cell = calls.at(this.environment).address(builder.output.ops, action);
        }
        if (action.kind.same(actClosure) || action.kind.same(actFunctionValue)) return this.callable === null ? null : callableValue(this.callable);
        if (action.kind.same(actMoveClosure)) return right;
        if (action.kind.same(actResourceBuild)) {
            const constant = constantValue(right);
            const message = constant === null ? null : constantText(constant);
            if (message === null) throw new Error("Missing error text");
            if (!reports.admitEvaluationBytes(this.site, 32)) return null;
            return errorValue(new LanguageError(action.type, faultThrow, message, null));
        }
        if (action.kind.same(actConstruct)) return this.invocation === null ? left : composite(calls.edit(this.invocation.id).takeReceiver());
        if (action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)) {
            if (this.environment === null) throw new Error("Missing receiver");
            return composite(calls.receiver(builder.output.constants, this.environment));
        }
        if (action.kind.same(actFieldRead) || action.kind.same(actFieldPlace) || action.kind.same(actFieldCopy)
            || action.kind.same(actIndexRead) || action.kind.same(actIndexPlace) || action.kind.same(actIndexCopy)) {
            const id = aggregate(left);
            if (id === null) throw new Error("Missing aggregate owner");
            const base: borrow<Aggregate> = id.published ? builder.output.constants.at(id) : calls.products.at(id);
            let position: uint32;
            if (action.kind.same(actFieldRead) || action.kind.same(actFieldPlace) || action.kind.same(actFieldCopy)) {
                if (base.fields === null) throw new Error("Expected declared fields");
                position = builder.bindings.fieldPosition(base.fields.declaration, builder.output.ops.field.get(action).field);
            } else {
                if (right === null) throw new Error("Missing index");
                const constant = constantValue(right);
                const bounded = constant === null ? null : constantFin(constant);
                position = bounded === null ? number(right).low : bounded.index;
                if (position >= base.count) return calculation.bounds();
            }
            const binding = base.binding(position);
            if (this.demand.needsCell()) {
                if (!reports.admitEvaluationBytes(this.site, base.fill === null ? 16 : 48)) return null;
                this.cell = binding ?? Location.element(id, position);
            }
            return binding === null ? base.direct(position) : calls.readAt(builder.output.constants, binding);
        }
        if (action.kind.same(actInitializeField) || action.kind.same(actReplaceField) || action.kind.same(actConditionalFieldWrite)
            || action.kind.same(actReplaceIndex) || action.kind.same(actInitializeLocal)
            || action.kind.same(actConditionalLocalWrite) || action.kind.same(actReplaceLocal)
            || action.kind.same(actInitializeParameter) || action.kind.same(actConditionalParameterWrite)
            || action.kind.same(actReplaceParameter)) {
            return right;
        }
        if (action.kind.same(actOperatorUpdate)) return this.invocation === null ? null : this.invocation.output(calls, builder);
        if (action.kind.same(actFixedArrayElements) || action.kind.same(actFixedArrayZero)) return left;
        if (action.kind.same(actFinFrom)) {
            if (right === null) throw new Error("Missing bounded index input");
            const type = this.specialization === null ? action.type : builder.output.instances.request(this.specialization).type(types, action.type);
            return fromIndex(types, type, number(right).low, this.site, reports);
        }
        if (action.kind.same(actTypeTest)) {
            if (right === null) throw new Error("Missing type test operand");
            const match = matches(types, (this.specialization === null ? builder.output.ops.test.get(action).partition : builder.output.instances.request(this.specialization).partition(this.node)).matched, right, this.site, reports);
            return match === null ? null : types.literals.logical(match);
        }
        if (action.kind.same(actOperatorCall) || action.kind.same(actValueCall) || action.kind.same(actMethodCall)
            || action.kind.same(actSourceCall)) {
            if (!builder.output.ops.resultCopyOf(action)) this.cell = this.invocation === null ? null : this.invocation.outputLocation();
            return this.invocation === null ? null : this.invocation.output(calls, builder);
        }
        if (action.kind.same(actDiscard)) return null;
        if (action.kind.same(actExplicitMove)) {
            if (this.environment === null) throw new Error("Missing move activation");
            const owner = this.cell === null
                ? calls.edit(this.environment).consume(builder.output.ops, builder.decision(syntax.ungroup(syntax.argument(this.node, 0))))
                : calls.take(this.cell);
            if (owner === null) throw new Error("Missing moved owner");
            this.cell = null;
            return owner;
        }
        if (action.kind.same(actBindLocal) || action.kind.same(actDeclareLocal)) {
            if (this.environment === null) throw new Error("Missing binding activation");
            const binding = builder.output.ops.local.get(action);
            if (binding.access.value()) {
                calls.edit(this.environment).bind(binding.local, right === null ? null : direct(right));
            } else {
                if (this.cell === null) throw new Error("Missing local origin");
                calls.edit(this.environment).bind(binding.local, indirect(this.cell));
            }
            return null;
        }
        if (action.kind.same(actParameterPlace) || action.kind.same(actParameterCopy) || action.kind.same(actParameterRead)) {
            if (this.environment === null) throw new Error("Missing parameter activation");
            return calls.parameter(builder.output.constants, this.environment, builder.output.ops.parameter.get(action).parameter);
        }
        if (action.kind.same(actComptime)) {
            const value = builder.output.ops.comptime.get(action).ready(instanceKey(this.specialization));
            return value === null ? right : runtime(value);
        }
        if (action.kind.same(actNumeric)) {
            const domain = numeric(types.kind(action.type));
            if (domain === null) throw new Error("Missing numeric literal domain");
            return numericValue(domain, builder.output.ops.number.get(action).bits);
        }
        if (action.kind.same(actStaticRead)) {
            if (this.specialization === null) return null;
            const type = builder.output.instances.request(this.specialization).type(types, builder.output.ops.staticRead.get(action).variable);
            return runtime(scalarConstant(types.staticValue(type)));
        }
        if (action.kind.same(actConstantRead)) {
            if (right !== null) return right;
            const constant = builder.action(builder.output.ops.constantRead.get(action).definition);
            return constant !== null && constant.kind.same(actModuleConstant) ? runtime(builder.output.ops.constant.get(constant).value) : null;
        }
        if (action.kind.same(actTrue) || action.kind.same(actFalse)) return types.literals.logical(action.kind.same(actTrue));
        if (action.kind.same(actString)) return textValue(syntax.stringValue(this.node));
        if (action.kind.same(actAbsence)) return types.literals.absence;
        if (action.kind.same(actLocalRead) || action.kind.same(actLocalPlace) || action.kind.same(actLocalCopy)) {
            return this.environment === null ? right : calls.local(builder.output.constants, this.environment, builder.output.ops.local.get(action).local);
        }
        if (action.kind.same(actGroup) || action.kind.same(actLiteralSign) || action.kind.same(actExplicitCopy)
            || action.kind.same(actCheckOverflow) || action.kind.same(actConditional) || action.kind.same(actCoalesce)
            || action.kind.same(actAndThen) || action.kind.same(actOrElse)) {
            return right;
        }
        if (action.kind.same(actNot)) {
            const test = logical(left);
            if (test === null) throw new Error("Missing boolean operand");
            return types.literals.logical(!test);
        }
        if (action.kind.same(actEqual) || action.kind.same(actNotEqual)) {
            if (left === null || right === null) throw new Error("Missing equality operand");
            const operand = builder.decision(syntax.child(this.node, 0));
            const same = equal(calls, types, operand, left, right, calculation);
            return types.literals.logical(action.kind.same(actEqual) ? same : !same);
        }
        if (action.kind.same(actConvert)) {
            const source = builder.decision(syntax.child(this.node, 1));
            const domain = numeric(types.kind(source.type));
            if (domain === null || right === null) throw new Error("Missing numeric source");
            const conversion = builder.output.ops.conversion.get(action);
            const bits = calculation.convert(number(right), domain, conversion.target.domain, conversion.policy);
            return bits === null ? null : numericValue(conversion.target.domain, bits);
        }
        if (action.kind.same(actCompound) || action.kind.same(actArithmetic)) {
            if (left === null || right === null) throw new Error("Missing arithmetic operand");
            const arithmetic = builder.output.ops.arithmetic.get(action);
            const first = number(left);
            const second = this.next === 2 ? number(right) : null;
            if (comparison(arithmetic.operator)) {
                if (second === null || action.kind.same(actCompound)) throw new Error("Invalid comparison operands");
                return types.literals.logical(calculation.compare(arithmetic.operator, arithmetic.domain, first, second));
            }
            const bits = calculation.calculate(arithmetic.operator, arithmetic.domain, arithmetic.policy, first, second);
            if (bits === null) return null;
            const value = numericValue(arithmetic.domain, bits);
            return action.kind.same(actCompound) ? this.update(calls, syntax, builder, value) : value;
        }
        throw new Error("Nonconstant operation");
    }
}

export function scalarOwner(syntax: Syntax, types: Types, action: LocalAction, instances: Instances, instance: InstanceId | null): boolean {
    if (!syntax.kind(action.local).same(formConst) || !action.access.value()) return false;
    const kind = types.kind(instance === null ? action.storage : instances.request(instance).type(types, action.storage));
    return kind.numeric() || kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindAbsence);
}

export function eligible(ops: Actions, syntax: Syntax, types: Types, action: Action, required: boolean, executing: boolean, instances: Instances, instance: InstanceId | null): boolean {
    if (action.kind.same(actResourceBuild)) return required && ops.resource.get(action).resourceKind.same(kindError);
    if (action.kind.same(actFixedArrayElements) || action.kind.same(actFixedArrayZero) || action.kind.same(actFinFrom)) return required;
    if (action.kind.same(actTypeTest)) {
        return instance !== null || (!types.open(ops.test.get(action).target.pattern) && !types.open(ops.test.get(action).partition.matched));
    }
    if (action.kind.same(actSourceCall) || action.kind.same(actFunctionValue)) {
        const target = action.kind.same(actSourceCall) ? ops.sourceCall.get(action).target : ops.named.get(action);
        return required && syntax.functionModifier(syntax.definition(target.declaration.index())) === null;
    }
    if (action.kind.same(actClosure) || action.kind.same(actMoveClosure) || action.kind.same(actValueCall)
        || action.kind.same(actMethodCall) || action.kind.same(actOperatorCall)
        || action.kind.same(actConstruct) || action.kind.same(actFieldRead) || action.kind.same(actFieldCopy)
        || action.kind.same(actIndexRead) || action.kind.same(actIndexCopy)) return required;
    if (executing) {
        if (action.kind.same(actOperatorUpdate) || action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)
            || action.kind.same(actInitializeField) || action.kind.same(actConditionalFieldWrite)
            || action.kind.same(actReplaceField) || action.kind.same(actFieldPlace) || action.kind.same(actIndexPlace)
            || action.kind.same(actReplaceIndex) || action.kind.same(actDiscard) || action.kind.same(actExplicitMove)
            || action.kind.same(actBindLocal) || action.kind.same(actDeclareLocal) || action.kind.same(actInitializeLocal)
            || action.kind.same(actConditionalLocalWrite) || action.kind.same(actReplaceLocal) || action.kind.same(actCompound)
            || action.kind.same(actInitializeParameter) || action.kind.same(actConditionalParameterWrite)
            || action.kind.same(actReplaceParameter) || action.kind.same(actParameterPlace) || action.kind.same(actParameterRead)
            || action.kind.same(actParameterCopy) || action.kind.same(actLocalPlace) || action.kind.same(actLocalRead)
            || action.kind.same(actLocalCopy)) {
            return true;
        }
    }
    if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) return scalarOwner(syntax, types, ops.local.get(action), instances, instance);
    if (action.kind.same(actComptime) || action.kind.same(actStaticRead) || action.kind.same(actConstantRead)
        || action.kind.same(actNumeric) || action.kind.same(actTrue) || action.kind.same(actFalse) || action.kind.same(actString)
        || action.kind.same(actAbsence) || action.kind.same(actGroup) || action.kind.same(actLiteralSign)
        || action.kind.same(actExplicitCopy) || action.kind.same(actCheckOverflow) || action.kind.same(actConditional)
        || action.kind.same(actCoalesce) || action.kind.same(actAndThen) || action.kind.same(actOrElse) || action.kind.same(actNot)
        || action.kind.same(actEqual) || action.kind.same(actNotEqual) || action.kind.same(actConvert)
        || action.kind.same(actArithmetic)) {
        return true;
    }
    return false;
}
