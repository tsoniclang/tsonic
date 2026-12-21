import { issueCredential } from "../platform/identity.js";
import { captureStorage } from "../check/captures.js";
import { InterfaceSupply } from "../check/interfaces.js";
import type { ResultAccess } from "../types/origins.js";
import { CheckedConstant } from "./constant.js";
import type { CheckedContext } from "../check/contexts.js";
import type { Suspension } from "../check/continuations.js";
import type { Capture } from "../check/environment.js";
import type { ReleaseKind, ReleaseRole, ReleaseSlot } from "../check/release.js";
import { type Closure, type Protection, type IndexSelection, type ResourceOperation, selectedSignature, type BranchOutcome, type UseKind, type ValueCall } from "../check/operations.js";
import { type ConversionRule, type NumericKind } from "../model/core.js";
import type { ContextId, DeclarationId, NodeId, TypeId, WitnessId } from "../model/ids.js";
import type { ArithmeticPolicy, NumericOperator } from "../model/operators.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { ArgumentAccess, ReceiverAccess, Environment } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export type InvocationEndpoint = "SourceEndpoint" | "TemplateEndpoint" | "RequirementEndpoint" | "InterfaceEndpoint"
    | "ExternalEndpoint" | "CallableValueEndpoint";

export class CheckedInterfaceDelivery {
    readonly #data: borrow<ProgramData>;
    readonly #supply: InterfaceSupply;
    readonly #witness: WitnessId | null;

    constructor(data: ProgramData, supply: owned<InterfaceSupply>, witness: owned<WitnessId | null>) {
        this.#data = data;
        if (witness === null) {
            this.#supply = supply;
        } else {
            const table = data.bodies.interfaces().table(witness);
            this.#supply = new InterfaceSupply(supply.site, table.source, table.destination, table.head, supply.access);
        }
        this.#witness = witness;
    }

    sourceType(): TypeRef { return issueCredential(this.#data.refs.type, this.#supply.source.index()); }
    interfaceType(): TypeRef { return issueCredential(this.#data.refs.type, this.#supply.destination.index()); }
    claimHead(): NodeRef { return issueCredential(this.#data.refs.node, this.#supply.head.index()); }
    access(): ReceiverAccess { return this.#supply.access; }
    closed(): boolean { return this.#witness !== null; }

    slotCount(): uint32 {
        if (this.#witness === null) throw new Error("Open interface delivery");
        return this.#data.bodies.interfaces().table(this.#witness).count();
    }

    requirementAt(slot: uint32): DeclarationRef {
        if (this.#witness === null) throw new Error("Open interface delivery");
        return issueCredential(this.#data.refs.declaration, this.#data.bodies.interfaces().table(this.#witness).at(slot).requirement.index());
    }

    implementationAt(slot: uint32): EntryRef {
        if (this.#witness === null) throw new Error("Open interface delivery");
        const target = this.#data.bodies.interfaces().table(this.#witness).at(slot).target;
        return issueCredential(this.#data.refs.entry, this.#data.bodies.targetEntry(target).index());
    }
}

function requireRelease(data: ProgramData, owner: CheckedContext, node: NodeId): ReleaseSlot {
    const slot = data.bodies.contextRelease(owner, node);
    if (slot === null) throw new Error("Not a release site");
    return slot;
}

export class CheckedUse {
    readonly #role: UseKind;
    readonly #node: NodeId;
    readonly #context: ContextId;
    readonly #data: borrow<ProgramData>;
    readonly #owner: CheckedContext;

    constructor(data: ProgramData, role: owned<UseKind>, node: owned<NodeId>, context: owned<ContextId>) {
        this.#data = data;
        this.#owner = data.bodies.context(context);
        this.#role = role;
        this.#node = node;
        this.#context = context;
    }

    #type(template: TypeId): TypeRef {
        const key = this.#owner.specialization;
        const actual = this.#data.bodies.projectType(this.#data.headers.types(), key, template);
        return issueCredential(this.#data.refs.type, actual.index());
    }

    kind(): UseKind { return this.#role; }
    node(): NodeRef { return issueCredential(this.#data.refs.node, this.#node.index()); }
    context(): ContextRef { return issueCredential(this.#data.refs.context, this.#context.index()); }

    core(): CoreRef | null {
        if (this.#role === "OperatorKey" || this.#role === "OperatorBase") {
            const group = this.#data.bindings.operatorMethod(this.#owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return issueCredential(this.#data.refs.core, group.tablePosition);
        }
        if (this.#role === "Decorator" || this.#role === "DecoratorName") {
            const role = this.#data.bindings.decorator(this.#owner.declaration);
            if (role === null) throw new Error("Missing decorator");
            return issueCredential(this.#data.refs.core, role.position);
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const binding = this.#data.bindings.typeBinding(this.#node);
            return binding !== null && binding.kind !== "Source" ? issueCredential(this.#data.refs.core, binding.position) : null;
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null) return null;
        if (action.kind === "FixedArrayElements" || action.kind === "FixedArrayZero"
            || action.kind === "ArrayTarget" || action.kind === "ArrayName" || action.kind === "FinFactory"
            || action.kind === "FinQualifier" || action.kind === "FinFactoryName") {
            return issueCredential(this.#data.refs.core, action.collection.position);
        }
        if (action.kind === "ResourceBuild") return issueCredential(this.#data.refs.core, action.resource.position);
        if (action.kind === "FinFrom") return issueCredential(this.#data.refs.core, action.target.collection.position);
        if (action.kind === "CheckOverflow" || action.kind === "OverflowTarget") {
            return issueCredential(this.#data.refs.core, action.scope.position);
        }
        if (action.kind === "Unsafe" || action.kind === "UnsafeTarget" || action.kind === "ComptimeTarget"
            || action.kind === "PatternTarget" || action.kind === "CopyTarget" || action.kind === "MoveTarget") {
            return issueCredential(this.#data.refs.core, action.operation.position);
        }
        if (action.kind === "Comptime" || action.kind === "TypeTest" || action.kind === "ExplicitCopy"
            || action.kind === "ExplicitMove" || action.kind === "MoveClosure") {
            return issueCredential(this.#data.refs.core, action.target.operation.position);
        }
        if (action.kind === "Convert") return issueCredential(this.#data.refs.core, action.target.scalar.position);
        if (action.kind === "ConversionTarget") return issueCredential(this.#data.refs.core, action.scalar.position);
        return null;
    }

    presentType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Coalesce") throw new Error("Not a coalescing expression");
        return this.#type(action.present);
    }

    matchedType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "TypeTest") throw new Error("Not a type test");
        const key = this.#owner.specialization;
        const partition = key === null ? action.partition : this.#data.bodies.instance(key).partition(this.#node);
        return issueCredential(this.#data.refs.type, partition.matched.index());
    }

    remainingType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "TypeTest") throw new Error("Not a type test");
        const key = this.#owner.specialization;
        const partition = key === null ? action.partition : this.#data.bodies.instance(key).partition(this.#node);
        return issueCredential(this.#data.refs.type, partition.remaining.index());
    }

    patternType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        const target = action !== null && action.kind === "TypeTest" ? action.target : action;
        if (target === null || target.kind !== "PatternTarget") throw new Error("Not a type test");
        return this.#type(target.pattern);
    }

    operator(): NumericOperator {
        if (this.#role === "OperatorKey") {
            const group = this.#data.bindings.operatorMethod(this.#owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return group.operator;
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && (action.kind === "OperatorCall" || action.kind === "OperatorUpdate")) return action.operator;
        if (action === null || (action.kind !== "Arithmetic" && action.kind !== "Compound")) throw new Error("Not arithmetic");
        return action.operator;
    }

    operandDomain(): NumericKind {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Arithmetic" && action.kind !== "Compound")) throw new Error("Not arithmetic");
        return action.domain;
    }

    arithmeticPolicy(): ArithmeticPolicy {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Arithmetic" && action.kind !== "Compound" && action.kind !== "Convert")) throw new Error("Not a numeric operation");
        return action.policy;
    }

    staticParameter(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "StaticRead") throw new Error("Not a static read");
        return issueCredential(this.#data.refs.type, action.variable.index());
    }

    constant(): CheckedConstant {
        const action = this.#data.bodies.actionAt(this.#node);
        const key = this.#owner.specialization;
        if (action !== null && action.kind === "StaticRead" && key !== null) {
            const types = this.#data.headers.types();
            return new CheckedConstant(this.#data, types.staticValue(this.#data.bodies.instance(key).type(types, action.variable)));
        }
        const value = action !== null && action.kind === "Comptime" ? action.ready(this.#owner.specialization === null ? 0 : this.#owner.specialization.key())
            : action !== null && action.kind === "ModuleConstant" ? action.value : null;
        if (value === null) throw new Error("Not a materialized constant");
        return new CheckedConstant(this.#data, value);
    }

    literalHigh(): uint32 {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Numeric") throw new Error("Not a numeric literal");
        return action.bits.high;
    }

    literalLow(): uint32 {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Numeric") throw new Error("Not a numeric literal");
        return action.bits.low;
    }

    conversionRule(): ConversionRule {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Convert") throw new Error("Not a conversion");
        return action.target.rule;
    }

    #functionTarget(): DeclarationId {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && (action.kind === "ExternalCall" || action.kind === "SourceCall")) return action.target.declaration;
        if (action === null || (action.kind !== "FunctionValue" && action.kind !== "FunctionTarget"
                && action.kind !== "ExternalValue" && action.kind !== "ExternalTarget")) throw new Error("Not a source function");
        return action.declaration;
    }

    localAccess(): ResultAccess {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "LocalName" && action.kind !== "CatchParameter" && action.kind !== "BindLocal"
                && action.kind !== "DeclareLocal" && action.kind !== "LocalRead"
                && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
                && action.kind !== "InitializeLocal" && action.kind !== "ConditionalLocalWrite"
                && action.kind !== "ReplaceLocal")) throw new Error("Not a local");
        return action.access;
    }

    local(): NodeRef {
        if (this.#role === "StaticArgument") {
            const source = this.#data.bindings.inputSource(this.#node);
            if (source !== null && source.kind === "Local") return issueCredential(this.#data.refs.node, source.declaration.index());
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "ArrowParameter" && action.kind !== "ArrowParameterName"
            && action.kind !== "LocalName" && action.kind !== "CatchParameter" && action.kind !== "DeclareLocal" && action.kind !== "BindLocal"
            && action.kind !== "LocalRead" && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
            && action.kind !== "ConditionalLocalWrite" && action.kind !== "InitializeLocal" && action.kind !== "ReplaceLocal")) throw new Error("Not a local binding");
        return issueCredential(this.#data.refs.node, action.local.index());
    }

    #index(): IndexSelection {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "IndexRead" && action.kind !== "IndexCopy" && action.kind !== "IndexPlace")) {
            throw new Error("Not an element selection");
        }
        return action;
    }

    #ordinal(action: IndexSelection): uint32 | null {
        const key = this.#owner.specialization;
        if (!action.dynamic() || key === null) return action.index;
        return this.#data.bodies.instance(key).constantIndex(this.#node);
    }

    indexMode(): "Constant" | "Bounded" | "Dynamic" {
        const action = this.#index();
        if (action.bounded) return "Bounded";
        return this.#ordinal(action) === null ? "Dynamic" : "Constant";
    }

    constantIndex(): uint32 {
        const index = this.#ordinal(this.#index());
        if (index === null) throw new Error("Not a constant index");
        return index;
    }

    storageType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "LocalRead" && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
                && action.kind !== "ParameterRead" && action.kind !== "ParameterCopy"
                && action.kind !== "ParameterPlace" && action.kind !== "FieldRead"
                && action.kind !== "PayloadRead" && action.kind !== "PayloadCopy"
                && action.kind !== "PayloadPlace" && action.kind !== "IndexRead"
                && action.kind !== "IndexCopy" && action.kind !== "IndexPlace"
                && action.kind !== "FieldCopy" && action.kind !== "FieldPlace")) throw new Error("Not a storage access");
        return this.#type(action.storage);
    }

    #requireLoop(): void {
        const form = this.#data.bindings.syntax().kind(this.#node);
        if (form !== "While" && form !== "For") throw new Error("Not a loop");
    }

    loopInitializer(): NodeRef | null {
        this.#requireLoop();
        const init = this.#data.bindings.syntax().loopInitializer(this.#node);
        return init === null ? null : issueCredential(this.#data.refs.node, init.index());
    }

    loopTest(): NodeRef | null {
        this.#requireLoop();
        const test = this.#data.bindings.syntax().loopTest(this.#node);
        return test === null ? null : issueCredential(this.#data.refs.node, test.index());
    }

    loopStep(): NodeRef | null {
        this.#requireLoop();
        const step = this.#data.bindings.syntax().loopStep(this.#node);
        return step === null ? null : issueCredential(this.#data.refs.node, step.index());
    }

    loopBody(): NodeRef {
        this.#requireLoop();
        return issueCredential(this.#data.refs.node, this.#data.bindings.syntax().loopBody(this.#node).index());
    }

    jumpTarget(): NodeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Break" && action.kind !== "Continue")) throw new Error("Not a loop transfer");
        return issueCredential(this.#data.refs.node, action.target.index());
    }

    branchOutcome(): BranchOutcome {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Branch" && action.kind !== "Conditional" && action.kind !== "Coalesce"
                && action.kind !== "AndThen" && action.kind !== "OrElse")) {
            throw new Error("Not a branch");
        }
        return action.outcome;
    }

    #protection(): borrow<Protection> {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Try") throw new Error("Not a protected region");
        return action;
    }

    catchReachable(): boolean { return this.#protection().catches; }
    finallyReachable(): boolean { return this.#protection().finalizes; }
    resumesPendingExit(): boolean { return this.#protection().resumes; }
    continuesNormally(): boolean { return this.#protection().continues; }

    interfaceDelivery(): CheckedInterfaceDelivery | null {
        const interfaces = this.#data.bodies.interfaces();
        const supply = interfaces.supply(this.#node);
        if (supply === null) return null;
        const witness = interfaces.witness(this.#owner.specialization, this.#node);
        if (witness === null && this.#owner.specialization !== null) return null;
        return new CheckedInterfaceDelivery(this.#data, supply, witness);
    }

    #interfaceReceiver(base: NodeId): TypeId | null {
        const receiver = this.#data.bodies.actionAt(base);
        if (receiver === null) throw new Error("Missing receiver");
        const types = this.#data.headers.types();
        const key = this.#owner.specialization;
        const type = this.#data.bodies.projectType(types, key, receiver.type);
        return types.kind(type) === "Interface" ? type : null;
    }

    interfaceType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "MethodCall") throw new Error("Not a method invocation");
        const type = this.#interfaceReceiver(action.target.base);
        if (type === null) throw new Error("Not an interface invocation");
        return issueCredential(this.#data.refs.type, type.index());
    }

    #sourceEndpoint(declaration: DeclarationId): InvocationEndpoint {
        const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, declaration);
        return entry === null ? "TemplateEndpoint" : "SourceEndpoint";
    }

    endpoint(): InvocationEndpoint {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && action.kind === "ExternalCall") return "ExternalEndpoint";
        if (action !== null && action.kind === "ValueCall") return "CallableValueEndpoint";
        if (action !== null && action.kind === "MethodCall") {
            if (action.target.bound !== null && this.#owner.specialization === null) return "RequirementEndpoint";
            return this.#interfaceReceiver(action.target.base) === null ? this.#sourceEndpoint(action.target.declaration) : "InterfaceEndpoint";
        }
        if (action !== null && action.kind === "SourceCall") return this.#sourceEndpoint(action.target.declaration);
        if (action !== null && (action.kind === "OperatorCall" || action.kind === "OperatorUpdate")) return this.#sourceEndpoint(action.declaration);
        if (action !== null && action.kind === "Construct" && action.initializer !== null) return this.#sourceEndpoint(action.initializer.declaration);
        throw new Error("Not a callable invocation");
    }

    requirementHead(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action !== null && action.kind === "MethodCall" ? action.target : action;
        if (method === null || (method.kind !== "MethodTarget" && method.kind !== "MethodName")) throw new Error("Not a method");
        return method.bound === null ? null : issueCredential(this.#data.refs.node, method.bound.index());
    }

    #valueCall(): ValueCall {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "ValueCall") throw new Error("Not a callable value invocation");
        return action;
    }

    callableAccess(): "Read" | "Mut" { return this.exclusiveCallableCount() === 0 ? "Read" : "Mut"; }

    exclusiveCallableCount(): uint32 { return this.#valueCall().exclusiveCount(); }

    exclusiveCallableAt(index: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, this.#valueCall().exclusiveAt(index).index());
    }

    receiverAccess(): ReceiverAccess | "Static" {
        if (this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") return "Static";
        if (this.#role === "Requirement" || this.#role === "Method" || this.#role === "MethodTemplate") {
            return this.#data.headers.receiverAccess(this.#data.bindings.syntax(), this.#owner.declaration);
        }
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action !== null && action.kind === "MethodCall" ? action.target : action;
        if (method === null || (method.kind !== "MethodTarget" && method.kind !== "MethodName")) throw new Error("Not a method");
        return method.access;
    }

    receiver(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action !== null && action.kind === "MethodCall" ? action.target : action;
        if (method === null || (method.kind !== "MethodTarget" && method.kind !== "MethodName")) throw new Error("Not a selected method");
        return method.access === "Static" ? null : issueCredential(this.#data.refs.node, method.base.index());
    }

    initializer(): DeclarationRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && (action.kind === "ResourceBuild" || action.kind === "FixedArrayZero"
                || action.kind === "FixedArrayElements")) return null;
        if (action === null || action.kind !== "Construct") throw new Error("Not a construction");
        return action.initializer === null ? null : issueCredential(this.#data.refs.declaration, action.initializer.declaration.index());
    }

    declaration(): DeclarationRef {
        if (this.#role === "StaticArgument") {
            const source = this.#data.bindings.inputSource(this.#node);
            if (source !== null && source.kind === "Constant") return issueCredential(this.#data.refs.declaration, source.owner.index());
        }
        const decision = this.#data.bodies.actionAt(this.#node);
        if (decision !== null && (decision.kind === "ConstantRead" || decision.kind === "OperatorCall"
                || decision.kind === "OperatorUpdate")) {
            return issueCredential(this.#data.refs.declaration, decision.declaration.index());
        }
        if (decision !== null && (decision.kind === "FieldName" || decision.kind === "FieldRead" || decision.kind === "FieldCopy"
                || decision.kind === "FieldPlace" || decision.kind === "ConditionalFieldWrite"
                || decision.kind === "InitializeField" || decision.kind === "ReplaceField")) {
            return issueCredential(this.#data.refs.declaration, decision.field.index());
        }
        if (decision !== null && (decision.kind === "MethodCall" || decision.kind === "MethodTarget"
                || decision.kind === "MethodName")) {
            const selected = decision.kind === "MethodCall" ? decision.target : decision;
            return issueCredential(this.#data.refs.declaration, selected.declaration.index());
        }
        if (decision !== null && decision.kind === "ClassQualifier") return issueCredential(this.#data.refs.declaration, decision.declaration.index());
        if (this.#role === "Construct" || this.#role === "ConstructorTarget" || this.#role === "ConstructorName") {
            if (decision === null) throw new Error("Missing construction");
            const owner = this.#data.headers.types().nominalOwner(decision.type);
            return issueCredential(this.#data.refs.declaration, owner.index());
        }
        if (this.#role === "FunctionValue" || this.#role === "FunctionTarget" || this.#role === "SourceCall"
            || this.#role === "ExternalValue" || this.#role === "ExternalTarget" || this.#role === "ExternalCall") {
            return issueCredential(this.#data.refs.declaration, this.#functionTarget().index());
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const type = this.#data.bindings.typeBinding(this.#node);
            if (type === null || type.kind !== "Source") throw new Error("Not a source type");
            return issueCredential(this.#data.refs.declaration, type.owner.index());
        }
        if (this.#role !== "ModuleConstant" && this.#role !== "ExternalFunction" && this.#role !== "Requirement" && this.#role !== "Interface"
            && this.#role !== "Method" && this.#role !== "StaticMethod" && this.#role !== "MethodTemplate"
            && this.#role !== "StaticMethodTemplate" && this.#role !== "Field" && this.#role !== "Constructor" && this.#role !== "ConstructorTemplate"
            && this.#role !== "Class" && this.#role !== "Function" && this.#role !== "FunctionTemplate" && this.#role !== "DefiningName" && this.#role !== "TypeAlias"
            && this.#role !== "TypeParameters" && this.#role !== "TypeParameter" && this.#role !== "TypeParameterName") {
            throw new Error("Not a declaration use");
        }
        return issueCredential(this.#data.refs.declaration, this.#owner.declaration.index());
    }

    callableType(): TypeRef {
        if (this.#role === "Requirement" || this.#role === "ExternalFunction" || this.#role === "Function" || this.#role === "FunctionTemplate"
            || this.#role === "Constructor" || this.#role === "ConstructorTemplate"
            || this.#role === "Method" || this.#role === "MethodTemplate"
            || this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") {
            return this.#type(this.#data.headers.callableType(this.#data.bindings.syntax(), this.#owner.declaration));
        }
        const action = this.#data.bodies.actionAt(this.#node);
        const signature = action === null ? null : selectedSignature(action);
        if (signature === null) throw new Error("Not a function or call");
        return this.#type(signature);
    }

    callee(): NodeRef {
        if (this.#role !== "ExplicitMove" && this.#role !== "MoveClosure" && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ExternalCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "ResourceBuild" && this.#role !== "ResourceCall" && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return issueCredential(this.#data.refs.node, this.#data.bindings.syntax().child(this.#node, 0).index());
    }

    resourceOperation(): ResourceOperation {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && action.kind === "ResourceCall") return action.target.operation;
        if (action !== null && action.kind === "ResourceTarget") return action.operation;
        throw new Error("Not a resource operation");
    }

    payloadGuard(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "PayloadRead" && action.kind !== "PayloadCopy" && action.kind !== "PayloadPlace")) {
            throw new Error("Not a payload projection");
        }
        return action.guard === null ? null : issueCredential(this.#data.refs.node, action.guard.index());
    }

    acknowledgement(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "ExternalCall") throw new Error("Not an external call");
        return action.acknowledgement === null ? null : issueCredential(this.#data.refs.node, action.acknowledgement.index());
    }

    #arguments(): Environment | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && (action.kind === "OperatorCall" || action.kind === "OperatorUpdate"
                || action.kind === "MethodTarget" || action.kind === "MethodName"
                || action.kind === "FunctionTarget" || action.kind === "ExternalTarget")) return action.actuals;
        if (action !== null && (action.kind === "SourceCall" || action.kind === "ExternalCall" || action.kind === "MethodCall")) return action.target.actuals;
        throw new Error("No named selection");
    }

    typeArgumentCount(): uint32 {
        const actuals = this.#arguments();
        return actuals === null ? 0 : actuals.count;
    }

    typeArgument(position: uint32): TypeRef {
        const argumentsList = this.#arguments();
        if (argumentsList === null) invalidRange("No type arguments");
        return this.#type(this.#data.headers.types().substitutionArgument(argumentsList, position));
    }

    argumentCount(): uint32 {
        if (this.#role !== "OperatorCall" && this.#role !== "OperatorUpdate" && this.#role !== "ExplicitMove" && this.#role !== "MoveClosure"
            && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ExternalCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "ResourceBuild" && this.#role !== "ResourceCall" && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return this.#data.bindings.syntax().argumentCount(this.#node);
    }

    #closure(): borrow<Closure> {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "Closure") throw new Error("Not an arrow");
        return action;
    }

    #capture(position: owned<uint32>): borrow<Capture> {
        const plan = this.#closure().captures;
        if (plan === null) invalidRange("Invalid capture");
        return plan.at(position);
    }

    captureCount(): uint32 {
        const plan = this.#closure().captures;
        return plan === null ? 0 : plan.count();
    }

    captureRoot(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, this.#capture(position).root.index());
    }

    captureSite(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, this.#capture(position).site.index());
    }

    captureStorage(position: uint32): TypeRef {
        const selected = this.#data.bodies.actionAt(this.#capture(position).site);
        if (selected === null) throw new Error("Missing captured place");
        return this.#type(captureStorage(selected));
    }

    captureDepth(position: uint32): uint32 { return this.#capture(position).depth; }

    captureGrant(position: uint32): ReceiverAccess {
        const closure = this.#closure();
        const plan = closure.captures;
        if (plan === null) invalidRange("Invalid capture");
        const capture = plan.at(position);
        return closure.moving ? "Owned" : capture.writes ? "Mut" : "Read";
    }

    captureWrites(position: uint32): boolean { return this.#capture(position).writes; }

    captureUseCount(): uint32 {
        this.#closure();
        return this.#data.bindings.captureCount(this.#node);
    }

    captureOccurrence(position: uint32): NodeRef {
        this.#closure();
        const use = this.#data.bindings.capture(this.#node, position);
        return issueCredential(this.#data.refs.node, use.occurrence.index());
    }

    captureSlot(position: uint32): uint32 {
        const plan = this.#closure().captures;
        const use = this.#data.bindings.capture(this.#node, position);
        const slot = plan === null ? null : plan.position(use.occurrence);
        if (slot === null) throw new Error("Unresolved capture");
        return slot;
    }

    copiesResult(): boolean {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "SourceCall" && action.kind !== "ExternalCall" && action.kind !== "MethodCall"
                && action.kind !== "ValueCall" && action.kind !== "OperatorCall"
                && action.kind !== "OperatorUpdate")) throw new Error("Not a result call");
        return action.resultCopy;
    }

    fieldInstallation(): ResultAccess {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "FieldPlace") throw new Error("Not a field destination");
        return action.installation;
    }

    fieldAccess(): ResultAccess {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "FieldName" && action.kind !== "FieldRead" && action.kind !== "FieldCopy"
                && action.kind !== "FieldPlace" && action.kind !== "ConditionalFieldWrite"
                && action.kind !== "InitializeField" && action.kind !== "ReplaceField")) throw new Error("Not a field selection");
        const field = this.#data.bindings.definition(action.field);
        return this.#data.headers.loanAccess(this.#data.bindings, this.#data.bindings.syntax().fieldType(field));
    }

    originArgument(position: uint32): NodeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        const signature = action === null ? null : selectedSignature(action);
        if (signature === null) throw new Error("Not an invocation");
        const origin = this.#data.headers.types().resultBinding(signature).at(position);
        if (origin.parameter !== null) return this.argumentAt(origin.parameter);
        const receiver = this.receiver();
        if (receiver === null) throw new Error("Missing origin receiver");
        return receiver;
    }

    argumentAt(slot: uint32): NodeRef {
        if (!isUint32(slot) || slot >= this.argumentCount()) invalidRange("Invalid argument");
        return issueCredential(this.#data.refs.node, this.#data.bindings.syntax().argument(this.#node, slot).index());
    }

    receiverPlace(): "Whole" | "Payload" {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "MethodCall" || action.target.access !== "Mut") throw new Error("Not an exclusive receiver");
        return this.#data.bodies.takesPayload(action.target.base) ? "Payload" : "Whole";
    }

    updatePlace(): "Whole" | "Payload" {
        if (this.#role !== "Compound" && this.#role !== "OperatorUpdate") throw new Error("Not an update");
        const actual = this.#data.bindings.syntax().child(this.#node, 0);
        return this.#data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    argumentPlace(slot: uint32): "Whole" | "Payload" {
        if (this.argumentAccess(slot) !== "MutArgument") throw new Error("Not an exclusive argument");
        const actual = this.#data.bindings.syntax().argument(this.#node, slot);
        return this.#data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    #suspension(): borrow<Suspension> {
        const operation = this.#data.bodies.actionAt(this.#node);
        if (operation === null || (operation.kind !== "Await" && operation.kind !== "Yield")) throw new Error("Not a suspension");
        return operation;
    }

    reachesSuspension(): boolean { return this.#suspension().reached(); }

    liveCount(): uint32 { return this.#suspension().count(); }

    liveSource(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, this.#suspension().at(position).source.index());
    }

    liveRole(position: uint32): "Binding" | "Prepared" {
        return this.#suspension().at(position).prepared ? "Prepared" : "Binding";
    }

    releaseKind(): ReleaseKind | null {
        const slot = this.#data.bodies.contextRelease(this.#owner, this.#node);
        return slot === null ? null : slot.kind;
    }

    releaseRole(): ReleaseRole { return requireRelease(this.#data, this.#owner, this.#node).role; }

    releaseStorage(): TypeRef {
        const slot = requireRelease(this.#data, this.#owner, this.#node);
        return issueCredential(this.#data.refs.type, slot.storage.index());
    }

    releaseRegion(): NodeRef {
        const slot = requireRelease(this.#data, this.#owner, this.#node);
        return issueCredential(this.#data.refs.node, slot.region.index());
    }

    requiresIndependentStorage(): boolean {
        return this.#data.bodies.requiresIndependent(this.#node);
    }

    argumentAccess(slot: uint32): ArgumentAccess | "MoveArgument" {
        if (!isUint32(slot) || slot >= this.argumentCount()) invalidRange("Invalid argument");
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && action.kind === "FixedArrayElements") return "OwnedArgument";
        const signature = action === null ? null : selectedSignature(action);
        if (action !== null && (action.kind === "ExplicitMove" || action.kind === "MoveClosure")) return "MoveArgument";
        if (signature === null) throw new Error("Missing invocation signature");
        return this.#data.headers.types().parameterAccess(signature, slot);
    }

    entry(): EntryRef {
        const method = this.#data.bodies.actionAt(this.#node);
        if (method !== null && (method.kind === "OperatorCall" || method.kind === "OperatorUpdate")) {
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, method.declaration);
            if (entry === null) throw new Error("Missing operator entry");
            return issueCredential(this.#data.refs.entry, entry.index());
        }
        if (method !== null && (method.kind === "MethodCall" || method.kind === "MethodTarget" || method.kind === "MethodName")) {
            const target = method.kind === "MethodCall" ? method.target : method;
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, target.declaration);
            if (entry === null) throw new Error("No concrete method entry");
            return issueCredential(this.#data.refs.entry, entry.index());
        }
        if (this.#role === "Construct") {
            const action = this.#data.bodies.actionAt(this.#node);
            if (action === null || action.kind !== "Construct" || action.initializer === null) throw new Error("No source initializer");
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, action.initializer.declaration);
            if (entry === null) throw new Error("No concrete initializer entry");
            return issueCredential(this.#data.refs.entry, entry.index());
        }
        if (this.#role === "FunctionValue" || this.#role === "FunctionTarget" || this.#role === "SourceCall") {
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, this.#functionTarget());
            if (entry === null) throw new Error("Missing function entry");
            return issueCredential(this.#data.refs.entry, entry.index());
        }
        if ((this.#role !== "Function" && this.#role !== "Constructor"
            && this.#role !== "Method" && this.#role !== "StaticMethod") || this.#owner.entry === null) throw new Error("Not an executable function");
        return issueCredential(this.#data.refs.entry, this.#owner.entry.index());
    }

    parameterPosition(): uint32 | null { return this.#data.bodies.parameterAt(this.#node); }

    type(): TypeRef {
        if (this.#role === "Interface") return this.#type(this.#data.headers.declaredType(this.#data.bindings.syntax(), this.#owner.declaration));
        if (this.#role === "Requirement" || this.#role === "ExternalFunction" || this.#role === "Function" || this.#role === "FunctionTemplate"
            || this.#role === "Constructor" || this.#role === "ConstructorTemplate"
            || this.#role === "Method" || this.#role === "MethodTemplate"
            || this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") throw new Error("Use callableType for functions");
        const type = this.#data.bodies.actionTypeAt(this.#node) ?? this.#data.headers.typeAt(this.#node);
        if (type === null) throw new Error("Expected a typed use");
        return this.#type(type);
    }

    scope(): ScopeRef {
        if ((this.#role !== "Block" && this.#data.bindings.syntax().kind(this.#node) !== "For") || this.#owner.inventory === null) {
            throw new Error("Not a lexical scope");
        }
        return issueCredential(this.#data.refs.scope, this.#data.bindings.scopeOf(this.#node).index());
    }
}
