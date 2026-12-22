import { type ArithmeticPolicy as ArithmeticPolicyKey, type NumericOperator as NumericOperatorKey, opAdd, opSubtract,
    opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual,
    opGreater, opGreaterEqual, opPositive, opNegate, opComplement, modeExact, modeWrapping, modeChecked, modeIEEE } from "../model/operators.js";
import type { UseKind, NumericOperator, ArithmeticPolicy, ReceiverAccess } from "../platform/vocabulary.js";
import { kindInterface } from "../model/type-kinds.js";
import { actAwait, actClosure, actExternalCall, actExternalTarget, actExternalValue, actFunctionTarget,
    actFunctionValue, actIndexCopy, actIndexPlace, actIndexRead, actMethodCall, actMethodName, actMethodTarget,
    actSourceCall, actTry, actValueCall, actYield } from "../check/action-kinds.js";
import { formFor, formWhile } from "../syntax/forms.js";
import { issueCredential } from "../platform/identity.js";
import type { Bodies, CheckedContext } from "../check/body-data.js";
import type { Capture, CapturePlan } from "../check/environment.js";
import type { ReleaseSlot } from "../check/release-profile.js";
import type { Closure, IndexSelection } from "../check/storage-actions.js";
import type { MethodSelection, ValueCall } from "../check/call-actions.js";
import type { Suspension, Protection } from "../check/flow-actions.js";
import { selectedTypeArguments } from "../check/call-targets.js";
import { type ContextId, type DeclarationId, type NodeId, type TypeId } from "../base/ids.js";
import { Error, invalidRange, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import { type PassingMode, type Environment } from "../types/type-rows.js";
import type { ProgramData } from "./data.js";
import type { TypeRef } from "./references.js";

export function operatorName(key: NumericOperatorKey): NumericOperator {
    if (key.same(opAdd)) return "Add";
    if (key.same(opSubtract)) return "Subtract";
    if (key.same(opMultiply)) return "Multiply";
    if (key.same(opDivide)) return "Divide";
    if (key.same(opRemainder)) return "Remainder";
    if (key.same(opBitAnd)) return "BitAnd";
    if (key.same(opBitOr)) return "BitOr";
    if (key.same(opBitXor)) return "BitXor";
    if (key.same(opShiftLeft)) return "ShiftLeft";
    if (key.same(opShiftRight)) return "ShiftRight";
    if (key.same(opLess)) return "Less";
    if (key.same(opLessEqual)) return "LessEqual";
    if (key.same(opGreater)) return "Greater";
    if (key.same(opGreaterEqual)) return "GreaterEqual";
    if (key.same(opPositive)) return "Positive";
    if (key.same(opNegate)) return "Negate";
    if (key.same(opComplement)) return "Complement";
    throw new Error("Unexpected NumericOperator");
}

export function modeName(key: ArithmeticPolicyKey): ArithmeticPolicy {
    if (key.same(modeExact)) return "Exact";
    if (key.same(modeWrapping)) return "Wrapping";
    if (key.same(modeChecked)) return "Checked";
    if (key.same(modeIEEE)) return "IEEE";
    throw new Error("Unexpected ArithmeticPolicy");
}

export function receiverAccess(mode: PassingMode): ReceiverAccess {
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    if (mode.owned()) return "Owned";
    throw new Error("Unknown receiver access");
}

export function functionTarget(bodies: Bodies, node: owned<NodeId>): DeclarationId {
    const action = bodies.actionAt(node);
    if (action !== null && (action.kind.same(actExternalCall) || action.kind.same(actSourceCall))) return bodies.ops.functionTarget(action).declaration;
    if (action === null || (!action.kind.same(actFunctionValue) && !action.kind.same(actFunctionTarget)
            && !action.kind.same(actExternalValue) && !action.kind.same(actExternalTarget))) throw new Error("Not a source function");
    return bodies.ops.named.get(action).declaration;
}

export function indexSelection(bodies: Bodies, node: owned<NodeId>): borrow<IndexSelection> {
    const action = bodies.actionAt(node);
    if (action === null || (!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace))) {
        throw new Error("Not an element selection");
    }
    return bodies.ops.index.get(action);
}

export function elementOrdinal(bodies: Bodies, owner: CheckedContext, node: NodeId, action: IndexSelection): uint32 | null {
    const key = owner.specialization;
    if (!action.dynamic() || key === null) return action.index;
    return bodies.instance(key).constantIndex(node);
}

export function requireLoop(syntax: Syntax, node: NodeId): void {
    const form = syntax.kind(node);
    if (!form.same(formWhile) && !form.same(formFor)) throw new Error("Not a loop");
}

export function protection(bodies: Bodies, node: owned<NodeId>): borrow<Protection> {
    const action = bodies.actionAt(node);
    if (action === null || !action.kind.same(actTry)) throw new Error("Not a protected region");
    return bodies.ops.protection.get(action);
}

export function valueCall(bodies: Bodies, node: owned<NodeId>): borrow<ValueCall> {
    const action = bodies.actionAt(node);
    if (action === null || !action.kind.same(actValueCall)) throw new Error("Not a callable value invocation");
    return bodies.ops.valueCall.get(action);
}

export function typeArguments(bodies: Bodies, node: owned<NodeId>): Environment | null {
    const action = bodies.actionAt(node);
    if (action === null) throw new Error("No named selection");
    return selectedTypeArguments(bodies.ops, action);
}

export function selectedMethod(bodies: Bodies, node: owned<NodeId>, message: owned<string>): borrow<MethodSelection> {
    const action = bodies.actionAt(node);
    if (action !== null && action.kind.same(actMethodCall)) return bodies.ops.methodCall.get(action).target;
    if (action !== null && (action.kind.same(actMethodTarget) || action.kind.same(actMethodName))) return bodies.ops.method.get(action);
    throw new Error(message);
}

export function selectedClosure(bodies: Bodies, node: owned<NodeId>): borrow<Closure> {
    const action = bodies.actionAt(node);
    if (action === null || !action.kind.same(actClosure)) throw new Error("Not an arrow");
    return bodies.ops.closure.get(action);
}

export function captureAt(bodies: Bodies, node: owned<NodeId>, position: owned<uint32>): borrow<Capture> {
    const plan: borrow<CapturePlan | null> = selectedClosure(bodies, node).captures;
    if (plan === null) invalidRange("Invalid capture");
    return plan.at(position);
}

export function suspension(bodies: Bodies, node: owned<NodeId>): borrow<Suspension> {
    const operation = bodies.actionAt(node);
    if (operation === null || (!operation.kind.same(actAwait) && !operation.kind.same(actYield))) throw new Error("Not a suspension");
    return bodies.ops.suspension.get(operation);
}

export function projectedType(data: ProgramData, owner: owned<CheckedContext>, template: owned<TypeId>): TypeRef {
    const key = owner.specialization;
    const actual = data.bodies.projectType(data.headers.types(), key, template);
    return issueCredential(data.refs.type, actual.position);
}

export function interfaceReceiver(data: ProgramData, owner: CheckedContext, base: NodeId): TypeId | null {
    const receiver = data.bodies.actionAt(base);
    if (receiver === null) throw new Error("Missing receiver");
    const types = data.headers.types();
    const key = owner.specialization;
    const type = data.bodies.projectType(types, key, receiver.type);
    return types.kind(type).same(kindInterface) ? type : null;
}

export function requireRelease(data: ProgramData, owner: CheckedContext, node: NodeId): ReleaseSlot {
    const slot = data.bodies.contextRelease(owner, node);
    if (slot === null) throw new Error("Not a release site");
    return slot;
}

export class CheckedUseFields {
    readonly role: UseKind;
    readonly node: NodeId;
    readonly context: ContextId;
    readonly data: borrow<ProgramData>;
    readonly owner: CheckedContext;

    constructor(data: ProgramData, role: owned<UseKind>, node: owned<NodeId>, context: owned<ContextId>) {
        this.data = data;
        this.owner = data.bodies.context(context);
        this.role = role;
        this.node = node;
        this.context = context;
    }
}
