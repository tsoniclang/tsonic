import { legacyArgument, legacyKind, legacyLoopBody, legacyLoopInitializer, legacyLoopStep, legacyLoopTest,
    formFor } from "../syntax/legacy.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ConversionRule, ResourceOperation, UseKind, BranchOutcome, NumericOperator, ArithmeticPolicy,
    ReceiverAccess, InvocationEndpoint, ReleaseRole, IndexMode, CallableAccess, CallReceiver, PlacePart, LiveRole, CallArgument } from "../platform/vocabulary.js";
import { numericName, type NumericKind } from "../types/type-names.js";
import { actArithmetic, actBreak, actCoalesce, actCompound, actContinue, actConvert, actExplicitMove, actFieldPlace,
    actFixedArrayElements, actMethodCall, actMoveClosure, actNumeric, actPatternTarget, actPayloadCopy,
    actPayloadPlace, actPayloadRead, actStaticRead, actTypeTest } from "../check/action-kinds.js";
import { issueCredential } from "../platform/identity.js";
import { captureStorage } from "../check/captures.js";
import { argumentAccess, resultAccess } from "./type-observations.js";
import type { ResultAccess } from "./observations.js";
import { CheckedConstant } from "./constant.js";
import type { CapturePlan } from "../check/environment.js";
import { type ReleaseKind, releaseName } from "./exits.js";
import { selectedSignature } from "../check/call-targets.js";
import { type ContextId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, NodeRef, ScopeRef, TypeRef } from "./references.js";
import { CheckedInterfaceDelivery } from "./interface-delivery.js";
import { modeName, indexSelection, elementOrdinal, requireLoop, protection, valueCall, selectedMethod,
    selectedClosure, captureAt, suspension, projectedType, requireRelease, CheckedUseFields } from "./use-fields.js";
import { selectedCore, selectedDeclaration, selectedEntry, selectedEndpoint, selectedCallableType,
    selectedReceiverAccess, selectedReceiver, selectedInitializer, selectedResourceOperation, selectedAcknowledgement,
    selectedArgumentCount, selectedInterfaceType, selectedCallee, selectedTypeArgumentCount, selectedTypeArgument } from "./use-targets.js";
import { selectedOperator, selectedConstant, selectedConversionRule, selectedType, selectedStorageType,
    selectedLocalAccess, selectedLocal, selectedFieldAccess, selectedCopiesResult, selectedBranchOutcome,
    selectedReleaseRole } from "./use-values.js";

export type { ConversionRule, ResourceOperation, UseKind, BranchOutcome, NumericOperator, ArithmeticPolicy,
    InvocationEndpoint } from "../platform/vocabulary.js";
export class CheckedUse {
    private readonly slot: PrivateRecord<CheckedUseFields>;

    constructor(data: ProgramData, role: owned<UseKind>, node: owned<NodeId>, context: owned<ContextId>) {
        this.slot = storeRecord("CheckedUse", new CheckedUseFields(data, role, node, context));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): UseKind { return readRecord(this, this.slot, "CheckedUse").role; }
    node(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, view.node.position);
    }
    context(): ContextRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.context, view.context.position);
    }

    core(): CoreRef | null {
        return selectedCore(readRecord(this, this.slot, "CheckedUse"));
    }

    presentType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actCoalesce)) throw new Error("Not a coalescing expression");
        return projectedType(view.data, view.owner, view.data.bodies.ops.coalesce.get(action).present);
    }

    matchedType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actTypeTest)) throw new Error("Not a type test");
        const key = view.owner.specialization;
        const partition = key === null ? view.data.bodies.ops.test.get(action).partition : view.data.bodies.instance(key).partition(view.node);
        return issueCredential(view.data.refs.type, partition.matched.position);
    }

    remainingType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actTypeTest)) throw new Error("Not a type test");
        const key = view.owner.specialization;
        const partition = key === null ? view.data.bodies.ops.test.get(action).partition : view.data.bodies.instance(key).partition(view.node);
        return issueCredential(view.data.refs.type, partition.remaining.position);
    }

    patternType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action !== null && action.kind.same(actTypeTest)) return projectedType(view.data, view.owner, view.data.bodies.ops.test.get(action).target.pattern);
        if (action === null || !action.kind.same(actPatternTarget)) throw new Error("Not a type test");
        return projectedType(view.data, view.owner, view.data.bodies.ops.patternTarget.get(action).pattern);
    }

    operator(): NumericOperator {
        return selectedOperator(readRecord(this, this.slot, "CheckedUse"));
    }

    operandDomain(): NumericKind {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actArithmetic) && !action.kind.same(actCompound))) throw new Error("Not arithmetic");
        return numericName(view.data.bodies.ops.arithmetic.get(action).domain);
    }

    arithmeticPolicy(): ArithmeticPolicy {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actArithmetic) && !action.kind.same(actCompound) && !action.kind.same(actConvert))) throw new Error("Not a numeric operation");
        return modeName(view.data.bodies.ops.policyOf(action));
    }

    staticParameter(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actStaticRead)) throw new Error("Not a static read");
        return issueCredential(view.data.refs.type, view.data.bodies.ops.staticRead.get(action).variable.position);
    }

    constant(): CheckedConstant {
        return selectedConstant(readRecord(this, this.slot, "CheckedUse"));
    }

    literalHigh(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actNumeric)) throw new Error("Not a numeric literal");
        return view.data.bodies.ops.number.get(action).bits.high;
    }

    literalLow(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actNumeric)) throw new Error("Not a numeric literal");
        return view.data.bodies.ops.number.get(action).bits.low;
    }

    conversionRule(): ConversionRule {
        return selectedConversionRule(readRecord(this, this.slot, "CheckedUse"));
    }

    localAccess(): ResultAccess {
        return selectedLocalAccess(readRecord(this, this.slot, "CheckedUse"));
    }

    local(): NodeRef {
        return selectedLocal(readRecord(this, this.slot, "CheckedUse"));
    }

    indexMode(): IndexMode {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = indexSelection(view.data.bodies, view.node);
        if (action.bounded) return "Bounded";
        return elementOrdinal(view.data.bodies, view.owner, view.node, action) === null ? "Dynamic" : "Constant";
    }

    constantIndex(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = indexSelection(view.data.bodies, view.node);
        const index = elementOrdinal(view.data.bodies, view.owner, view.node, action);
        if (index === null) throw new Error("Not a constant index");
        return index;
    }

    storageType(): TypeRef {
        return selectedStorageType(readRecord(this, this.slot, "CheckedUse"));
    }

    loopInitializer(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const init = legacyLoopInitializer(syntax, view.node);
        return init === null ? null : issueCredential(view.data.refs.node, init.position);
    }

    loopTest(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const test = legacyLoopTest(syntax, view.node);
        return test === null ? null : issueCredential(view.data.refs.node, test.position);
    }

    loopStep(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const step = legacyLoopStep(syntax, view.node);
        return step === null ? null : issueCredential(view.data.refs.node, step.position);
    }

    loopBody(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        return issueCredential(view.data.refs.node, legacyLoopBody(syntax, view.node).position);
    }

    jumpTarget(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actBreak) && !action.kind.same(actContinue))) throw new Error("Not a loop transfer");
        return issueCredential(view.data.refs.node, view.data.bodies.ops.jump.get(action).target.position);
    }

    branchOutcome(): BranchOutcome {
        return selectedBranchOutcome(readRecord(this, this.slot, "CheckedUse"));
    }

    catchReachable(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return protection(view.data.bodies, view.node).catches;
    }
    finallyReachable(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return protection(view.data.bodies, view.node).finalizes;
    }
    resumesPendingExit(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return protection(view.data.bodies, view.node).resumes;
    }
    continuesNormally(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return protection(view.data.bodies, view.node).continues;
    }

    interfaceDelivery(): CheckedInterfaceDelivery | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const interfaces = view.data.bodies.interfaces();
        const supply = interfaces.supply(view.node);
        if (supply === null) return null;
        const witness = interfaces.witness(view.owner.specialization, view.node);
        if (witness === null && view.owner.specialization !== null) return null;
        return new CheckedInterfaceDelivery(view.data, supply, witness);
    }

    interfaceType(): TypeRef {
        return selectedInterfaceType(readRecord(this, this.slot, "CheckedUse"));
    }

    endpoint(): InvocationEndpoint {
        return selectedEndpoint(readRecord(this, this.slot, "CheckedUse"));
    }

    requirementHead(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const method = selectedMethod(view.data.bodies, view.node, "Not a method");
        return method.bound === null ? null : issueCredential(view.data.refs.node, method.bound.position);
    }

    callableAccess(): CallableAccess { return this.exclusiveCallableCount() === 0 ? "Read" : "Mut"; }

    exclusiveCallableCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        return valueCall(view.data.bodies, view.node).exclusiveCount();
    }

    exclusiveCallableAt(index: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, valueCall(view.data.bodies, view.node).exclusiveAt(index).position);
    }

    receiverAccess(): CallReceiver {
        return selectedReceiverAccess(readRecord(this, this.slot, "CheckedUse"));
    }

    receiver(): NodeRef | null {
        return selectedReceiver(readRecord(this, this.slot, "CheckedUse"));
    }

    initializer(): DeclarationRef | null {
        return selectedInitializer(readRecord(this, this.slot, "CheckedUse"));
    }

    declaration(): DeclarationRef {
        return selectedDeclaration(readRecord(this, this.slot, "CheckedUse"));
    }

    callableType(): TypeRef {
        return selectedCallableType(readRecord(this, this.slot, "CheckedUse"));
    }

    callee(): NodeRef {
        return selectedCallee(readRecord(this, this.slot, "CheckedUse"));
    }

    resourceOperation(): ResourceOperation {
        return selectedResourceOperation(readRecord(this, this.slot, "CheckedUse"));
    }

    payloadGuard(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy) && !action.kind.same(actPayloadPlace))) {
            throw new Error("Not a payload projection");
        }
        const guard = view.data.bodies.ops.payload.get(action).guard;
        return guard === null ? null : issueCredential(view.data.refs.node, guard.position);
    }

    acknowledgement(): NodeRef | null {
        return selectedAcknowledgement(readRecord(this, this.slot, "CheckedUse"));
    }

    typeArgumentCount(): uint32 {
        return selectedTypeArgumentCount(readRecord(this, this.slot, "CheckedUse"));
    }

    typeArgument(position: owned<uint32>): TypeRef {
        return selectedTypeArgument(readRecord(this, this.slot, "CheckedUse"), position);
    }

    argumentCount(): uint32 {
        return selectedArgumentCount(readRecord(this, this.slot, "CheckedUse"));
    }

    captureCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const plan: borrow<CapturePlan | null> = selectedClosure(view.data.bodies, view.node).captures;
        return plan === null ? 0 : plan.count();
    }

    captureRoot(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, captureAt(view.data.bodies, view.node, position).root.position);
    }

    captureSite(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, captureAt(view.data.bodies, view.node, position).site.position);
    }

    captureStorage(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const selected = view.data.bodies.actionAt(captureAt(view.data.bodies, view.node, position).site);
        if (selected === null) throw new Error("Missing captured place");
        return projectedType(view.data, view.owner, captureStorage(view.data.bodies.ops, selected));
    }

    captureDepth(position: uint32): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        return captureAt(view.data.bodies, view.node, position).depth;
    }

    captureGrant(position: uint32): ReceiverAccess {
        const view = readRecord(this, this.slot, "CheckedUse");
        const closure = selectedClosure(view.data.bodies, view.node);
        const plan: borrow<CapturePlan | null> = closure.captures;
        if (plan === null) invalidRange("Invalid capture");
        const capture = plan.at(position);
        return closure.moving ? "Owned" : capture.writes ? "Mut" : "Read";
    }

    captureWrites(position: uint32): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return captureAt(view.data.bodies, view.node, position).writes;
    }

    captureUseCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        selectedClosure(view.data.bodies, view.node);
        return view.data.bindings.captureCount(view.node);
    }

    captureOccurrence(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        selectedClosure(view.data.bodies, view.node);
        const use = view.data.bindings.capture(view.node, position);
        return issueCredential(view.data.refs.node, use.occurrence.position);
    }

    captureSlot(position: uint32): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const plan: borrow<CapturePlan | null> = selectedClosure(view.data.bodies, view.node).captures;
        const use = view.data.bindings.capture(view.node, position);
        const slot = plan === null ? null : plan.position(use.occurrence);
        if (slot === null) throw new Error("Unresolved capture");
        return slot;
    }

    copiesResult(): boolean {
        return selectedCopiesResult(readRecord(this, this.slot, "CheckedUse"));
    }

    fieldInstallation(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actFieldPlace)) throw new Error("Not a field destination");
        return resultAccess(view.data.bodies.ops.field.get(action).installation);
    }

    fieldAccess(): ResultAccess {
        return selectedFieldAccess(readRecord(this, this.slot, "CheckedUse"));
    }

    originArgument(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        const signature = action === null ? null : selectedSignature(view.data.bodies.ops, action);
        if (signature === null) throw new Error("Not an invocation");
        const origin = view.data.headers.types().resultBinding(signature).at(position);
        if (origin.parameter !== null) return this.argumentAt(origin.parameter);
        const receiver = this.receiver();
        if (receiver === null) throw new Error("Missing origin receiver");
        return receiver;
    }

    argumentAt(slot: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (!isUint32(slot) || slot >= this.argumentCount()) invalidRange("Invalid argument");
        return issueCredential(view.data.refs.node, legacyArgument(view.data.bindings.syntax(), view.node, slot).position);
    }

    receiverPlace(): PlacePart {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actMethodCall) || !view.data.bodies.ops.methodCall.get(action).target.mutatesReceiver()) throw new Error("Not an exclusive receiver");
        return view.data.bodies.takesPayload(view.data.bodies.ops.methodCall.get(action).target.base) ? "Payload" : "Whole";
    }

    updatePlace(): PlacePart {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role !== "Compound" && view.role !== "OperatorUpdate") throw new Error("Not an update");
        const actual = view.data.bindings.syntax().child(view.node, 0);
        return view.data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    argumentPlace(slot: uint32): PlacePart {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (this.argumentAccess(slot) !== "MutArgument") throw new Error("Not an exclusive argument");
        const actual = legacyArgument(view.data.bindings.syntax(), view.node, slot);
        return view.data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    reachesSuspension(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return suspension(view.data.bodies, view.node).reached();
    }

    liveCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        return suspension(view.data.bodies, view.node).count();
    }

    liveSource(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, suspension(view.data.bodies, view.node).at(position).source.position);
    }

    liveRole(position: uint32): LiveRole {
        const view = readRecord(this, this.slot, "CheckedUse");
        return suspension(view.data.bodies, view.node).at(position).prepared ? "Prepared" : "Binding";
    }

    releaseKind(): ReleaseKind | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const slot = view.data.bodies.contextRelease(view.owner, view.node);
        return slot === null ? null : releaseName(slot);
    }

    releaseRole(): ReleaseRole {
        return selectedReleaseRole(readRecord(this, this.slot, "CheckedUse"));
    }

    releaseStorage(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const slot = requireRelease(view.data, view.owner, view.node);
        return issueCredential(view.data.refs.type, slot.storage.position);
    }

    releaseRegion(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const slot = requireRelease(view.data, view.owner, view.node);
        return issueCredential(view.data.refs.node, slot.region.position);
    }

    requiresIndependentStorage(): boolean {
        const view = readRecord(this, this.slot, "CheckedUse");
        return view.data.bodies.requiresIndependent(view.node);
    }

    argumentAccess(slot: uint32): CallArgument {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (!isUint32(slot) || slot >= this.argumentCount()) invalidRange("Invalid argument");
        const action = view.data.bodies.actionAt(view.node);
        if (action !== null && action.kind.same(actFixedArrayElements)) return "OwnedArgument";
        const signature = action === null ? null : selectedSignature(view.data.bodies.ops, action);
        if (action !== null && (action.kind.same(actExplicitMove) || action.kind.same(actMoveClosure))) return "MoveArgument";
        if (signature === null) throw new Error("Missing invocation signature");
        return argumentAccess(view.data.headers.types().parameterAccess(signature, slot));
    }

    entry(): EntryRef {
        return selectedEntry(readRecord(this, this.slot, "CheckedUse"));
    }

    parameterPosition(): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        return view.data.bodies.parameterAt(view.node);
    }

    type(): TypeRef {
        return selectedType(readRecord(this, this.slot, "CheckedUse"));
    }

    scope(): ScopeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if ((view.role !== "Block" && !legacyKind(view.data.bindings.syntax(), view.node).same(formFor)) || view.owner.inventory === null) {
            throw new Error("Not a lexical scope");
        }
        return issueCredential(view.data.refs.scope, view.data.bindings.scopeOf(view.node).position);
    }
}
