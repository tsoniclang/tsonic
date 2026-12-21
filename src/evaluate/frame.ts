import type { Instances } from "../check/instances.js";
import { fromIndex } from "./collections.js";
import { Activation } from "./execute.js";
import type { Calls } from "./slots.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { Action, ActionKind, LocalAction } from "../check/operations.js";
import type { InstanceId, NodeId, TypeId, WitnessId } from "../model/ids.js";
import type { OperationFault, Reports } from "../model/issues.js";
import type { NumericFault } from "../model/operators.js";
import { EvaluationSite } from "../model/limits.js";
import { Error, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { editRow, rowCount, type List } from "../platform/list.js";
import type { FloatCodec } from "../platform/ieee.js";
import type { Syntax } from "../syntax/tree.js";
import { calculate, convert, equalNumbers } from "../types/arithmetic.js";
import { numeric, type Types } from "../types/formation.js";
import type { NumericBits } from "../platform/bits.js";
import { aggregate, type Callable, type CallId, ConstantNumber, ConstantText, LanguageError, Location, type RuntimeValue } from "../types/value.js";

export type UnresolvedFact = "Dynamic" | "Fault";
export type Fact = RuntimeValue | UnresolvedFact;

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
    if (value === true || value === false || value === "Absence" || value.kind !== "Number") {
        throw new Error("Expected numeric operand");
    }
    return value.bits;
}

function result(types: Types, action: Action, value: NumericBits | boolean | NumericFault): RuntimeValue | NumericFault {
    if (value === "Overflow" || value === "ZeroDivisor" || value === "ShiftRange" || value === "ConversionRange") return value;
    if (value === true || value === false) return value;
    const domain = action.kind === "Compound" ? action.domain : numeric(types.kind(action.type));
    if (domain === null) throw new Error("Missing numeric result domain");
    return new ConstantNumber(domain, value);
}

function equal(calls: Calls, types: Types, first: Action, left: RuntimeValue, right: RuntimeValue, codec: mut<FloatCodec>): boolean {
    if (left === "Absence") return right === "Absence";
    if (left === true) return right === true;
    if (left === false) return right === false;
    if (right === "Absence" || right === true || right === false) return false;
    if (left.kind === "Text") return right.kind === "Text" && left.value === right.value;
    if (left.kind === "Nominal" && right.kind === "Nominal") return calls.products.at(left).sameIdentity(calls.products.at(right));
    const domain = numeric(types.kind(first.type));
    if (domain === null || left.kind !== "Number" || right.kind !== "Number") throw new Error("Wrong equality operands");
    return equalNumbers(left.bits, right.bits, domain, codec);
}

function matches(types: Types, matched: TypeId, value: RuntimeValue, site: EvaluationSite, reports: mut<Reports>): boolean | null {
    const actual = types.valueType(value);
    if (types.kind(matched) !== "Union") return matched.index() === actual.index();
    for (let index: uint32 = 0; index < types.alternativeCount(matched); index += 1) {
        if (!reports.admitOperation(site)) return null;
        if (types.alternative(matched, index).index() === actual.index()) return true;
    }
    return false;
}

export function decision(builder: BodyBuilder, node: owned<NodeId>): borrow<Action> {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing selected constant input");
    return action;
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
    first: Fact | null;
    private later: Fact | null;

    constructor(calls: mut<Calls>, node: NodeId, action: Action, enabled: boolean, site: EvaluationSite, staticInput: boolean,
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
        this.first = null;
        this.later = null;
        this.specialization = specialization;
        this.active = active;
        this.environment = environment;
        this.invocation = action.kind === "SourceCall" || action.kind === "ValueCall" || action.kind === "MethodCall" || action.kind === "OperatorCall"
            || action.kind === "OperatorUpdate" || (action.kind === "Construct" && action.initializer !== null) ? new Activation(calls) : null;
        this.site = site;
        this.node = node;
        this.role = action.kind;
        this.enabled = enabled;
        this.staticInput = staticInput;
        this.next = action.kind === "SourceCall" || action.kind === "Construct" || action.kind === "ResourceBuild" || action.kind === "MoveClosure"
            || (action.kind === "MethodCall" && action.target.access === "Static")
            || action.kind === "TypeTest" || action.kind === "InitializeLocal"
            || action.kind === "FixedArrayElements" || action.kind === "FixedArrayZero" || action.kind === "FinFrom"
            || action.kind === "ConditionalParameterWrite" || action.kind === "InitializeParameter"
            || action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceParameter"
            || action.kind === "Comptime" || action.kind === "Convert" || action.kind === "ExplicitCopy" || action.kind === "ExplicitMove"
            || action.kind === "CheckOverflow" ? 1 : 0;
    }

    private wait(this: mut<Frame>, continuation: Resume, value: owned<RuntimeValue | null>): void {
        if (this.continuation !== null) throw new Error("Unconsumed cleanup continuation");
        this.first = value;
        this.later = null;
        this.continuation = continuation;
    }

    deferResult(this: mut<Frame>, value: owned<RuntimeValue | null>): void { this.wait(deliverResult, value); }
    deferWrite(this: mut<Frame>, value: owned<RuntimeValue>): void { this.wait(installValue, value); }
    deferFailure(this: mut<Frame>, error: owned<LanguageError>): void { this.wait(escapeFailure, error); }
    waiting(): boolean { return this.continuation !== null; }

    pendingFailure(): LanguageError | null {
        if (this.continuation === null || !this.continuation.escaping()) return null;
        const value = this.first;
        if (value === null || value === true || value === false || value === "Fault" || value === "Dynamic"
            || value === "Absence" || value.kind !== "Error") throw new Error("Missing pending failure");
        return value;
    }

    resume(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder): RuntimeValue | null {
        if (this.continuation === null || this.continuation.escaping()) throw new Error("Expected pending delivery");
        const replace = this.continuation.replacing();
        this.continuation = null;
        const value = this.first;
        this.first = null;
        if (value === "Fault" || value === "Dynamic") throw new Error("Unresolved pending delivery");
        if (!replace) return value;
        if (value === null) throw new Error("Missing replacement");
        return this.update(calls, syntax, builder, value);
    }

    inputCall(): CallId | null {
        if (!this.running) return this.role === "ConstantRead" ? null : this.environment;
        if (this.invocation === null) throw new Error("Missing active call storage");
        return this.invocation.id;
    }

    inputSite(syntax: Syntax, node: NodeId, reports: mut<Reports>): EvaluationSite {
        const span = syntax.span(node);
        return this.invocation !== null || this.role === "ConstantRead" || this.role === "LocalRead" || this.role === "LocalCopy"
            ? reports.induced(span, this.site) : new EvaluationSite(span, this.site.depth);
    }

    hasTemporaries(count: uint32): boolean {
        if (this.cleanupStart === null) return false;
        if (count < this.cleanupStart) throw new Error("Crossed temporary boundary");
        return count > this.cleanupStart;
    }

    handoff(this: mut<Frame>, rows: mut<List<Temporary>>, position: uint32): void {
        const kind = this.role;
        if (!this.running && (kind === "Group" || kind === "Coalesce" || kind === "Conditional")
            && this.cleanupStart === null) {
            this.forwarded = position;
            return;
        }
        let receipt = editRow(rows, position);
        if (receipt.value === null) throw new Error("Consumed temporary");
        if (!this.running && (this.invocation !== null || kind === "FixedArrayElements")) {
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
        if (this.forwarded !== null || value === true || value === false || value === "Absence"
            || (value.kind !== "Callable" && value.kind !== "Interface" && aggregate(value) === null)) return false;
        if (this.cleanupStart !== null && this.demand.owning()) return false;
        const release = builder.releaseAt(this.node, this.specialization);
        return release !== null && release.role === "Temporary";
    }

    input(this: mut<Frame>, syntax: Syntax, builder: BodyBuilder, action: Action, required: boolean, initializers: boolean): NodeId | null {
        if (this.captured !== null || action.kind === "FunctionValue") return null;
        if (action.kind === "Closure") {
            const plan = action.captures;
            return this.environment === null && plan !== null && this.next < plan.count() ? plan.at(this.next).site : null;
        }
        if (action.kind === "MethodCall" && this.next === 0) return action.target.base;
        if ((action.kind === "SourceCall" || action.kind === "MethodCall" || action.kind === "TypeTest" || action.kind === "FinFrom")
            && this.next === 1) this.next = syntax.firstArgument(this.node);
        if (action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy") {
            return this.next === 0 ? syntax.child(this.node, 0) : null;
        }
        if (action.kind === "DeclareLocal") return null;
        if (action.kind === "BindLocal" && this.next === 0) this.next = syntax.childCount(this.node) - 1;
        if (action.kind === "Comptime" && ((!required && !builder.preparation.trial())
            || action.ready(this.specialization === null ? 0 : this.specialization.key()) !== null)) return null;
        if (action.kind === "ConstantRead") {
            const definition = action.definition;
            return required && initializers && this.next === 0 && builder.action(definition) === null ? syntax.constantValue(definition) : null;
        }
        if (action.kind === "LocalRead" || action.kind === "LocalCopy") {
            if (this.environment !== null) return null;
            const local = action.local;
            return this.next === 0 ? syntax.child(local, syntax.childCount(local) - 1) : null;
        }
        return this.next < syntax.childCount(this.node) ? syntax.child(this.node, this.next) : null;
    }

    delivery(action: Action): InputMode {
        if (this.running) {
            if (this.invocation === null || !this.invocation.returning()) return valueInput;
            return this.invocation.loan ? locationInput : ownerInput;
        }
        if (action.kind === "BindLocal") return action.access === "Value" ? ownerInput : locationInput;
        if (action.kind === "InitializeLocal" || action.kind === "ConditionalLocalWrite"
            || action.kind === "ReplaceLocal" || action.kind === "InitializeParameter"
            || action.kind === "ConditionalParameterWrite" || action.kind === "ReplaceParameter"
            || action.kind === "FixedArrayElements") {
            return ownerInput;
        }
        if (action.kind === "Conditional") return this.next > 1 ? this.demand.forwarded() : valueInput;
        if (action.kind === "Coalesce" || action.kind === "Group") return this.demand.forwarded();
        if (action.kind === "ExplicitMove") return projectionInput;
        if (action.kind === "ReplaceIndex" || action.kind === "InitializeField"
            || action.kind === "ConditionalFieldWrite" || action.kind === "ReplaceField") {
            return this.next === 1 ? projectionInput : ownerInput;
        }
        if (action.kind === "OperatorUpdate" || action.kind === "Compound") return this.next === 1 ? projectionInput : valueInput;
        return valueInput;
    }

    take(this: mut<Frame>, calls: mut<Calls>, value: owned<Fact | null>, cell: owned<Location | null>, mode: InputMode): void {
        if (mode.installation()) {
            if (cell === null || this.role !== "InitializeField") throw new Error("Missing checked field origin");
            this.referent = cell;
        }
        else if (!this.running && mode.needsCell()
            && (!mode.argument() || (this.role === "OperatorUpdate" && this.next === 1))) this.cell = cell;
        if (this.role === "FixedArrayElements") {
            if (this.first === null || this.first === true || this.first === false || this.first === "Absence"
                || this.first === "Fault" || this.first === "Dynamic" || this.first.kind !== "FixedArray"
                || value === "Dynamic" || value === "Fault" || value === null) {
                throw new Error("Unresolved array element");
            }
            calls.products.edit(this.first).append(value);
            return;
        }
        if (this.invocation !== null) {
            if (value === "Dynamic" || value === "Fault") throw new Error("Unresolved function input");
            if (this.running) this.invocation.receive(value, cell);
            else if (this.role === "ValueCall" && this.next === 1) {
                if (value === null || value === true || value === false || value === "Absence" || value.kind !== "Callable") {
                    throw new Error("Missing callable value");
                }
                this.callable = value;
            }
            else if (this.role === "MethodCall" && this.next === 1) {
                if (value !== null && value !== true && value !== false && value !== "Absence" && value.kind === "Interface") {
                    this.witness = value.witness;
                    calls.edit(this.invocation.id).installReceiver(value.payload);
                } else {
                    const receiver = aggregate(value);
                    if (receiver === null) throw new Error("Missing instance receiver");
                    calls.edit(this.invocation.id).installReceiver(mode.argument() && cell !== null ? cell : receiver);
                }
            } else {
                if (value === null || (mode.exclusive() && cell === null)) throw new Error("Missing selected argument");
                calls.edit(this.invocation.id).argument(mode.argument() && cell !== null ? cell : value);
            }
            return;
        }
        if (this.next === 1) this.first = value;
        else if (value !== null) this.later = value;
    }

    takeCapture(this: mut<Frame>): RuntimeValue {
        if (this.role !== "Closure" || this.next === 0) throw new Error("Expected static capture");
        const value = this.next === 1 ? this.first : this.later;
        if (value === null || value === "Fault" || value === "Dynamic") throw new Error("Missing static capture");
        if (this.next === 1) this.first = null;
        else this.later = null;
        return value;
    }

    faulted(): boolean {
        return this.first === "Fault" || this.later === "Fault";
    }

    executeNext(): boolean {
        if (!this.enabled || this.first === "Fault") return false;
        if (this.next === 0) return true;
        if (this.role === "AndThen") return this.first === true;
        if (this.role === "OrElse") return this.first === false;
        if (this.role === "Coalesce") return this.first === "Absence";
        if (this.role === "Conditional") return this.first === (this.next === 1);
        return true;
    }

    update(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, value: owned<RuntimeValue>): null {
        if (this.environment === null) throw new Error("Missing update activation");
        const action = decision(builder, this.node);
        if (this.cell !== null) {
            const release = action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite"
                ? builder.releaseAt(this.node, this.specialization) : null;
            const install = release !== null && release.role === "Installation";
            calls.write(this.cell, this.referent ?? value, install);
            return null;
        }
        if (action.kind === "ReplaceLocal" || action.kind === "InitializeLocal" || action.kind === "ConditionalLocalWrite") {
            calls.assign(this.environment, action.local, value);
            return null;
        }
        if (action.kind === "ReplaceParameter" || action.kind === "InitializeParameter" || action.kind === "ConditionalParameterWrite") {
            calls.replace(this.environment, action.parameter, value);
            return null;
        }
        const place = decision(builder, syntax.ungroup(syntax.child(this.node, 0)));
        if (place.kind === "ParameterPlace") calls.replace(this.environment, place.parameter, value);
        else if (place.kind === "LocalPlace") calls.assign(this.environment, place.local, value);
        else throw new Error("Missing update destination");
        return null;
    }

    prior(calls: Calls, syntax: Syntax, builder: BodyBuilder): RuntimeValue | null {
        if (this.cell !== null) return calls.readAt(builder.constants, this.cell);
        if (this.environment === null) throw new Error("Missing replacement activation");
        const action = this.role === "OperatorUpdate"
            ? decision(builder, syntax.ungroup(syntax.child(this.node, 0))) : decision(builder, this.node);
        return calls.prior(builder.constants, this.environment, action);
    }

    replacement(): boolean {
        if (this.role === "OperatorUpdate" || this.role === "InitializeField"
            || this.role === "ReplaceField" || this.role === "ConditionalFieldWrite"
            || this.role === "ReplaceIndex" || this.role === "InitializeLocal"
            || this.role === "ConditionalLocalWrite" || this.role === "ReplaceLocal"
            || this.role === "InitializeParameter" || this.role === "ConditionalParameterWrite"
            || this.role === "ReplaceParameter") {
            return true;
        }
        return false;
    }

    pendingConstruction(calls: Calls): boolean {
        return this.role === "Construct" && this.running && this.invocation !== null && calls.at(this.invocation.id).hasReceiver();
    }

    copies(action: Action): boolean {
        if (action.kind === "MethodCall" || action.kind === "SourceCall" || action.kind === "OperatorCall"
            || action.kind === "OperatorUpdate" || action.kind === "ValueCall") return action.resultCopy;
        return action.kind === "LocalCopy" || action.kind === "ParameterCopy" || action.kind === "ExplicitCopy"
            || action.kind === "IndexCopy" || action.kind === "FieldCopy" || action.kind === "ReceiverCopy"
            || (action.kind === "ConstantRead" && action.owned) || (action.kind === "Comptime" && this.demand.owning());
    }

    complete(this: mut<Frame>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, types: Types, codec: mut<FloatCodec>,
        reports: mut<Reports>): Fact | OperationFault | null {
        const action = decision(builder, this.node);
        if (!this.enabled) return null;
        if (this.captured !== null) {
            if (this.demand.needsCell()) this.cell = this.captured;
            return calls.readAt(builder.constants, this.captured);
        }
        const left = this.first;
        const right = this.later ?? left;
        if (left === "Dynamic" || right === "Dynamic") throw new Error("Dynamic subexpression in constant");
        if (left === "Fault" || right === "Fault") return "Fault";
        if (this.demand.location() && this.environment !== null && (action.kind === "ParameterRead"
            || action.kind === "LocalRead" || action.kind === "Receiver")) {
            if (!reports.admitEvaluationBytes(this.site, scalarBytes)) return null;
            this.cell = calls.at(this.environment).address(action);
        }
        if (action.kind === "Closure" || action.kind === "FunctionValue") return this.callable;
        if (action.kind === "MoveClosure") return right;
        if (action.kind === "ResourceBuild") {
            if (right === null || right === true || right === false || right === "Absence" || right.kind !== "Text") {
                throw new Error("Missing error text");
            }
            if (!reports.admitEvaluationBytes(this.site, 32)) return null;
            return new LanguageError(action.type, "Throw", right.value, null);
        }
        if (action.kind === "Construct") return this.invocation === null ? left : calls.edit(this.invocation.id).takeReceiver();
        if (action.kind === "Receiver" || action.kind === "ReceiverCopy") {
            if (this.environment === null) throw new Error("Missing receiver");
            return calls.receiver(builder.constants, this.environment);
        }
        if (action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy"
            || action.kind === "IndexRead" || action.kind === "IndexPlace" || action.kind === "IndexCopy") {
            const id = aggregate(left);
            if (id === null) throw new Error("Missing aggregate owner");
            const base = calls.contents(builder.constants, id);
            let position: uint32;
            if (action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy") {
                if (base.fields === null) throw new Error("Expected declared fields");
                position = builder.bindings.fieldPosition(base.fields.declaration, action.field);
            } else {
                if (right === null || right === true || right === false || right === "Absence") throw new Error("Missing index");
                position = right.kind === "Fin" ? right.index : number(right).low;
                if (position >= base.count) return "Bounds";
            }
            const binding = base.binding(position);
            if (this.demand.needsCell()) {
                if (!reports.admitEvaluationBytes(this.site, base.fill === null ? 16 : 48)) return null;
                this.cell = binding ?? new Location(id, position);
            }
            return binding === null ? base.direct(position) : calls.readAt(builder.constants, binding);
        }
        if (action.kind === "InitializeField" || action.kind === "ReplaceField" || action.kind === "ConditionalFieldWrite"
            || action.kind === "ReplaceIndex" || action.kind === "InitializeLocal"
            || action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceLocal"
            || action.kind === "InitializeParameter" || action.kind === "ConditionalParameterWrite"
            || action.kind === "ReplaceParameter") {
            return right;
        }
        if (action.kind === "OperatorUpdate") return this.invocation === null ? null : this.invocation.output(calls, builder);
        if (action.kind === "FixedArrayElements" || action.kind === "FixedArrayZero") return left;
        if (action.kind === "FinFrom") {
            if (right === null) throw new Error("Missing bounded index input");
            const type = this.specialization === null ? action.type : builder.instances.request(this.specialization).type(types, action.type);
            return fromIndex(types, type, number(right).low, this.site, reports);
        }
        if (action.kind === "TypeTest") {
            if (right === null) throw new Error("Missing type test operand");
            return matches(types, (this.specialization === null ? action.partition : builder.instances.request(this.specialization).partition(this.node)).matched, right, this.site, reports);
        }
        if (action.kind === "OperatorCall" || action.kind === "ValueCall" || action.kind === "MethodCall"
            || action.kind === "SourceCall") {
            if (!action.resultCopy) this.cell = this.invocation === null ? null : this.invocation.outputLocation();
            return this.invocation === null ? null : this.invocation.output(calls, builder);
        }
        if (action.kind === "Discard") return null;
        if (action.kind === "ExplicitMove") {
            if (this.environment === null) throw new Error("Missing move activation");
            const owner = this.cell === null
                ? calls.edit(this.environment).consume(decision(builder, syntax.ungroup(syntax.argument(this.node, 0))))
                : calls.take(this.cell);
            if (owner === null) throw new Error("Missing moved owner");
            this.cell = null;
            return owner;
        }
        if (action.kind === "BindLocal" || action.kind === "DeclareLocal") {
            if (this.environment === null) throw new Error("Missing binding activation");
            if (action.access !== "Value" && this.cell === null) throw new Error("Missing local origin");
            calls.edit(this.environment).bind(action.local, action.access === "Value" ? right : this.cell);
            return null;
        }
        if (action.kind === "ParameterPlace" || action.kind === "ParameterCopy" || action.kind === "ParameterRead") {
            if (this.environment === null) throw new Error("Missing parameter activation");
            return calls.parameter(builder.constants, this.environment, action.parameter);
        }
        if (action.kind === "Comptime") return action.ready(this.specialization === null ? 0 : this.specialization.key()) ?? right ?? "Dynamic";
        if (action.kind === "Numeric") return result(types, action, action.bits);
        if (action.kind === "StaticRead") {
            if (this.specialization === null) return "Dynamic";
            return types.staticValue(builder.instances.request(this.specialization).type(types, action.variable));
        }
        if (action.kind === "ConstantRead") {
            if (right !== null) return right;
            const constant = builder.action(action.definition);
            return constant !== null && constant.kind === "ModuleConstant" ? constant.value : "Dynamic";
        }
        if (action.kind === "True") return true;
        if (action.kind === "False") return false;
        if (action.kind === "String") return new ConstantText(syntax.stringValue(this.node));
        if (action.kind === "Absence") return "Absence";
        if (action.kind === "LocalRead" || action.kind === "LocalPlace" || action.kind === "LocalCopy") {
            return this.environment === null ? right : calls.local(builder.constants, this.environment, action.local);
        }
        if (action.kind === "Group" || action.kind === "LiteralSign" || action.kind === "ExplicitCopy"
            || action.kind === "CheckOverflow" || action.kind === "Conditional" || action.kind === "Coalesce"
            || action.kind === "AndThen" || action.kind === "OrElse") {
            return right;
        }
        if (action.kind === "Not") return left === false;
        if (action.kind === "Equal" || action.kind === "NotEqual") {
            if (left === null || right === null) throw new Error("Missing equality operand");
            const operand = decision(builder, syntax.child(this.node, 0));
            const same = equal(calls, types, operand, left, right, codec);
            return action.kind === "Equal" ? same : !same;
        }
        if (action.kind === "Convert") {
            const source = decision(builder, syntax.child(this.node, 1));
            const domain = numeric(types.kind(source.type));
            if (domain === null || right === null) throw new Error("Missing numeric source");
            return result(types, action, convert(number(right), domain, action.target.scalar.domain, action.policy, codec));
        }
        if (action.kind === "Compound" || action.kind === "Arithmetic") {
            if (left === null || right === null) throw new Error("Missing arithmetic operand");
            const second = this.next === 2 ? number(right) : null;
            const value = result(types, action, calculate(action.operator, action.domain, action.policy, number(left), second, codec));
            if (action.kind !== "Compound" || value === "Overflow" || value === "ZeroDivisor"
                || value === "ShiftRange" || value === "ConversionRange") return value;
            return this.update(calls, syntax, builder, value);
        }
        throw new Error("Nonconstant operation");
    }
}

export function scalarOwner(syntax: Syntax, types: Types, action: LocalAction, instances: Instances, instance: InstanceId | null): boolean {
    if (syntax.kind(action.local) !== "Const" || action.access !== "Value") return false;
    const kind = types.kind(instance === null ? action.storage : instances.request(instance).type(types, action.storage));
    return numeric(kind) !== null || kind === "String" || kind === "Boolean" || kind === "Absence";
}

export function eligible(syntax: Syntax, types: Types, action: Action, required: boolean, executing: boolean, instances: Instances, instance: InstanceId | null): boolean {
    if (action.kind === "ResourceBuild") return required && action.resource.name === "Error";
    if (action.kind === "FixedArrayElements" || action.kind === "FixedArrayZero" || action.kind === "FinFrom") return required;
    if (action.kind === "TypeTest") {
        return instance !== null || (!types.open(action.target.pattern) && !types.open(action.partition.matched));
    }
    if (action.kind === "SourceCall" || action.kind === "FunctionValue") {
        const target = action.kind === "SourceCall" ? action.target : action;
        return required && syntax.functionKind(syntax.definition(target.declaration.index())) === "Ordinary";
    }
    if (action.kind === "Closure" || action.kind === "MoveClosure" || action.kind === "ValueCall"
        || action.kind === "MethodCall" || action.kind === "OperatorCall"
        || action.kind === "Construct" || action.kind === "FieldRead" || action.kind === "FieldCopy"
        || action.kind === "IndexRead" || action.kind === "IndexCopy") return required;
    if (executing) {
        if (action.kind === "OperatorUpdate" || action.kind === "Receiver" || action.kind === "ReceiverCopy"
            || action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite"
            || action.kind === "ReplaceField" || action.kind === "FieldPlace" || action.kind === "IndexPlace"
            || action.kind === "ReplaceIndex" || action.kind === "Discard" || action.kind === "ExplicitMove"
            || action.kind === "BindLocal" || action.kind === "DeclareLocal" || action.kind === "InitializeLocal"
            || action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceLocal" || action.kind === "Compound"
            || action.kind === "InitializeParameter" || action.kind === "ConditionalParameterWrite"
            || action.kind === "ReplaceParameter" || action.kind === "ParameterPlace" || action.kind === "ParameterRead"
            || action.kind === "ParameterCopy" || action.kind === "LocalPlace" || action.kind === "LocalRead"
            || action.kind === "LocalCopy") {
            return true;
        }
    }
    if (action.kind === "LocalRead" || action.kind === "LocalCopy") return scalarOwner(syntax, types, action, instances, instance);
    if (action.kind === "Comptime" || action.kind === "StaticRead" || action.kind === "ConstantRead"
        || action.kind === "Numeric" || action.kind === "True" || action.kind === "False" || action.kind === "String"
        || action.kind === "Absence" || action.kind === "Group" || action.kind === "LiteralSign"
        || action.kind === "ExplicitCopy" || action.kind === "CheckOverflow" || action.kind === "Conditional"
        || action.kind === "Coalesce" || action.kind === "AndThen" || action.kind === "OrElse" || action.kind === "Not"
        || action.kind === "Equal" || action.kind === "NotEqual" || action.kind === "Convert"
        || action.kind === "Arithmetic") {
        return true;
    }
    return false;
}
