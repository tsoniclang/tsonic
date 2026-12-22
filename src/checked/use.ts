import { formFor, formWhile } from "../syntax/forms.js";
import { headerAnnotation, headerArityLiteral, headerBlock, headerClass, headerConstraintApplication,
    headerConstructor, headerConstructorBound, headerConstructorTemplate, headerDecorator, headerDecoratorName,
    headerDefiningName, headerExternalFunction, headerField, headerFunction, headerFunctionTemplate,
    headerImplements, headerInterface, headerMagnitude, headerMethod, headerMethodTemplate, headerOperatorBase,
    headerOperatorKey, headerOriginTerm, headerParameter, headerParameterName, headerPrivate, headerPublic,
    headerReadonly, headerReceiverName, headerReceiverParameter, headerRequirement, headerSignatureInput,
    headerSignatureName, headerStatic, headerStaticArgument, headerStaticBound, headerStaticMethod,
    headerStaticMethodTemplate, headerTypeAlias, headerTypeArguments, headerTypeHead, headerTypeName,
    headerTypeParameter, headerTypeParameterName, headerTypeParameters } from "../check/header-uses.js";
import { issueCredential } from "../platform/identity.js";
import { captureStorage } from "../check/captures.js";
import { InterfaceSupply } from "../check/interfaces.js";
import { argumentAccess, type ArgumentAccess, resultAccess, type ResultAccess } from "./observations.js";
import { CheckedConstant } from "./constant.js";
import type { Bodies, CheckedContext } from "../check/contexts.js";
import type { Capture, CapturePlan } from "../check/environment.js";
import type { ReleaseSlot } from "../check/release.js";
import { type ReleaseKind, releaseName } from "./exits.js";
import { type Closure, type MethodSelection, type Suspension, type Protection, type IndexSelection, resourceWeaken, resourceUpgrade, resourceLock, resourceLoad, resourceStore, selectedSignature, selectedTypeArguments, sourceDeclaration, type ActionKind, type ValueCall } from "../check/operations.js";
import { type ConversionRule, type NumericKind } from "../model/core.js";
import type { ContextId, DeclarationId, NodeId, TypeId, WitnessId } from "../model/ids.js";
import { type ArithmeticPolicy as ArithmeticPolicyKey, type NumericOperator as NumericOperatorKey, opAdd, opSubtract,
    opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual,
    opGreater, opGreaterEqual, opPositive, opNegate, opComplement, modeExact, modeWrapping, modeChecked, modeIEEE }
    from "../model/operators.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import type { PassingMode, Environment } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export type ResourceOperation = "Weaken" | "Upgrade" | "Lock" | "Load" | "Store";

export type UseKind = ActionKind | "Method" | "MethodTemplate" | "StaticMethod" | "StaticMethodTemplate" |
    "Constructor" | "ConstructorTemplate" | "Function" | "FunctionTemplate" | "ExternalFunction" | "Interface" |
    "Requirement" | "Field" | "Class" | "TypeAlias" | "StaticArgument" | "StaticBound" | "Magnitude" |
    "OperatorKey" | "OperatorBase" | "ConstructorBound" | "ArityLiteral" | "ConstraintApplication" |
    "TypeArguments" | "Implements" | "ReceiverParameter" | "ReceiverName" | "Static" | "Private" | "Public" |
    "Readonly" | "Decorator" | "DecoratorName" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation" |
    "Block" | "OriginTerm" | "SignatureInput" | "SignatureName" | "TypeName" | "TypeHead" | "TypeParameters" |
    "TypeParameter" | "TypeParameterName";

export function useKind(bodies: Bodies, site: NodeId, context: ContextId): UseKind | null {
    const role = bodies.headerAt(site, context);
    if (role === null) {
        const action = bodies.actionIn(site, context);
        return action === null ? null : action.kind;
    }
    if (role.same(headerMethod)) return "Method";
    if (role.same(headerMethodTemplate)) return "MethodTemplate";
    if (role.same(headerStaticMethod)) return "StaticMethod";
    if (role.same(headerStaticMethodTemplate)) return "StaticMethodTemplate";
    if (role.same(headerConstructor)) return "Constructor";
    if (role.same(headerConstructorTemplate)) return "ConstructorTemplate";
    if (role.same(headerFunction)) return "Function";
    if (role.same(headerFunctionTemplate)) return "FunctionTemplate";
    if (role.same(headerExternalFunction)) return "ExternalFunction";
    if (role.same(headerInterface)) return "Interface";
    if (role.same(headerRequirement)) return "Requirement";
    if (role.same(headerField)) return "Field";
    if (role.same(headerClass)) return "Class";
    if (role.same(headerTypeAlias)) return "TypeAlias";
    if (role.same(headerStaticArgument)) return "StaticArgument";
    if (role.same(headerStaticBound)) return "StaticBound";
    if (role.same(headerMagnitude)) return "Magnitude";
    if (role.same(headerOperatorKey)) return "OperatorKey";
    if (role.same(headerOperatorBase)) return "OperatorBase";
    if (role.same(headerConstructorBound)) return "ConstructorBound";
    if (role.same(headerArityLiteral)) return "ArityLiteral";
    if (role.same(headerConstraintApplication)) return "ConstraintApplication";
    if (role.same(headerTypeArguments)) return "TypeArguments";
    if (role.same(headerImplements)) return "Implements";
    if (role.same(headerReceiverParameter)) return "ReceiverParameter";
    if (role.same(headerReceiverName)) return "ReceiverName";
    if (role.same(headerStatic)) return "Static";
    if (role.same(headerPrivate)) return "Private";
    if (role.same(headerPublic)) return "Public";
    if (role.same(headerReadonly)) return "Readonly";
    if (role.same(headerDecorator)) return "Decorator";
    if (role.same(headerDecoratorName)) return "DecoratorName";
    if (role.same(headerDefiningName)) return "DefiningName";
    if (role.same(headerParameter)) return "Parameter";
    if (role.same(headerParameterName)) return "ParameterName";
    if (role.same(headerAnnotation)) return "Annotation";
    if (role.same(headerBlock)) return "Block";
    if (role.same(headerOriginTerm)) return "OriginTerm";
    if (role.same(headerSignatureInput)) return "SignatureInput";
    if (role.same(headerSignatureName)) return "SignatureName";
    if (role.same(headerTypeName)) return "TypeName";
    if (role.same(headerTypeHead)) return "TypeHead";
    if (role.same(headerTypeParameters)) return "TypeParameters";
    if (role.same(headerTypeParameter)) return "TypeParameter";
    if (role.same(headerTypeParameterName)) return "TypeParameterName";
    throw new Error("Missing checked header name");
}

export type BranchOutcome = "Then" | "Else" | "Either" | "Neither";

export type NumericOperator = "Add" | "Subtract" | "Multiply" | "Divide" | "Remainder" | "BitAnd" | "BitOr" |
    "BitXor" | "ShiftLeft" | "ShiftRight" | "Less" | "LessEqual" | "Greater" | "GreaterEqual" | "Positive" |
    "Negate" | "Complement";

function operatorName(key: NumericOperatorKey): NumericOperator {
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

export type ArithmeticPolicy = "Exact" | "Wrapping" | "Checked" | "IEEE";

function modeName(key: ArithmeticPolicyKey): ArithmeticPolicy {
    if (key.same(modeExact)) return "Exact";
    if (key.same(modeWrapping)) return "Wrapping";
    if (key.same(modeChecked)) return "Checked";
    if (key.same(modeIEEE)) return "IEEE";
    throw new Error("Unexpected ArithmeticPolicy");
}

type ReceiverAccess = "Read" | "Mut" | "Owned";

function receiverAccess(mode: PassingMode): ReceiverAccess {
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    if (mode.owned()) return "Owned";
    throw new Error("Unknown receiver access");
}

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
    access(): ReceiverAccess { return receiverAccess(this.#supply.access); }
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

function functionTarget(bodies: Bodies, node: owned<NodeId>): DeclarationId {
    const action = bodies.actionAt(node);
    if (action !== null && (action.kind === "ExternalCall" || action.kind === "SourceCall")) return action.target.declaration;
    if (action === null || (action.kind !== "FunctionValue" && action.kind !== "FunctionTarget"
            && action.kind !== "ExternalValue" && action.kind !== "ExternalTarget")) throw new Error("Not a source function");
    return action.declaration;
}

function indexSelection(bodies: Bodies, node: owned<NodeId>): borrow<IndexSelection> {
    const action = bodies.actionAt(node);
    if (action === null || (action.kind !== "IndexRead" && action.kind !== "IndexCopy" && action.kind !== "IndexPlace")) {
        throw new Error("Not an element selection");
    }
    return action;
}

function elementOrdinal(bodies: Bodies, owner: CheckedContext, node: NodeId, action: IndexSelection): uint32 | null {
    const key = owner.specialization;
    if (!action.dynamic() || key === null) return action.index;
    return bodies.instance(key).constantIndex(node);
}

function requireLoop(syntax: Syntax, node: NodeId): void {
    const form = syntax.kind(node);
    if (!form.same(formWhile) && !form.same(formFor)) throw new Error("Not a loop");
}

function protection(bodies: Bodies, node: owned<NodeId>): borrow<Protection> {
    const action = bodies.actionAt(node);
    if (action === null || action.kind !== "Try") throw new Error("Not a protected region");
    return action;
}

function valueCall(bodies: Bodies, node: owned<NodeId>): borrow<ValueCall> {
    const action = bodies.actionAt(node);
    if (action === null || action.kind !== "ValueCall") throw new Error("Not a callable value invocation");
    return action;
}

function typeArguments(bodies: Bodies, node: owned<NodeId>): Environment | null {
    const action = bodies.actionAt(node);
    if (action === null) throw new Error("No named selection");
    return selectedTypeArguments(action);
}

function selectedMethod(bodies: Bodies, node: owned<NodeId>, message: owned<string>): borrow<MethodSelection> {
    const action = bodies.actionAt(node);
    if (action !== null && action.kind === "MethodCall") return action.target;
    if (action !== null && (action.kind === "MethodTarget" || action.kind === "MethodName")) return action;
    throw new Error(message);
}

function selectedClosure(bodies: Bodies, node: owned<NodeId>): borrow<Closure> {
    const action = bodies.actionAt(node);
    if (action === null || action.kind !== "Closure") throw new Error("Not an arrow");
    return action;
}

function captureAt(bodies: Bodies, node: owned<NodeId>, position: owned<uint32>): borrow<Capture> {
    const plan: borrow<CapturePlan | null> = selectedClosure(bodies, node).captures;
    if (plan === null) invalidRange("Invalid capture");
    return plan.at(position);
}

function suspension(bodies: Bodies, node: owned<NodeId>): borrow<Suspension> {
    const operation = bodies.actionAt(node);
    if (operation === null || (operation.kind !== "Await" && operation.kind !== "Yield")) throw new Error("Not a suspension");
    return operation;
}

function projectedType(data: ProgramData, owner: CheckedContext, template: TypeId): TypeRef {
    const key = owner.specialization;
    const actual = data.bodies.projectType(data.headers.types(), key, template);
    return issueCredential(data.refs.type, actual.index());
}

function interfaceReceiver(data: ProgramData, owner: CheckedContext, base: NodeId): TypeId | null {
    const receiver = data.bodies.actionAt(base);
    if (receiver === null) throw new Error("Missing receiver");
    const types = data.headers.types();
    const key = owner.specialization;
    const type = data.bodies.projectType(types, key, receiver.type);
    return types.kind(type) === "Interface" ? type : null;
}

type ReleaseRole = "Binding" | "Temporary" | "Installation" | "Overwrite";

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
            return issueCredential(this.#data.refs.core, role.id.position);
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const binding = this.#data.bindings.coreType(this.#node);
            return binding !== null ? issueCredential(this.#data.refs.core, binding.id.position) : null;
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
        return projectedType(this.#data, this.#owner, action.present);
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
        if (action !== null && action.kind === "TypeTest") return projectedType(this.#data, this.#owner, action.target.pattern);
        if (action === null || action.kind !== "PatternTarget") throw new Error("Not a type test");
        return projectedType(this.#data, this.#owner, action.pattern);
    }

    operator(): NumericOperator {
        if (this.#role === "OperatorKey") {
            const group = this.#data.bindings.operatorMethod(this.#owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return operatorName(group.slot.operation);
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "OperatorCall" && action.kind !== "OperatorUpdate"
            && action.kind !== "Arithmetic" && action.kind !== "Compound")) throw new Error("Not arithmetic");
        return operatorName(action.operator);
    }

    operandDomain(): NumericKind {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Arithmetic" && action.kind !== "Compound")) throw new Error("Not arithmetic");
        return action.domain;
    }

    arithmeticPolicy(): ArithmeticPolicy {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "Arithmetic" && action.kind !== "Compound" && action.kind !== "Convert")) throw new Error("Not a numeric operation");
        return modeName(action.policy);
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
        if (action !== null && action.kind === "ModuleConstant") {
            return new CheckedConstant(this.#data, action.value);
        }
        if (action !== null && action.kind === "ConstantRead") {
            const definition = this.#data.bodies.actionAt(action.definition);
            if (definition === null || definition.kind !== "ModuleConstant") throw new Error("Missing module constant");
            return new CheckedConstant(this.#data, definition.value);
        }
        if (action !== null && action.kind === "Comptime") {
            const value = action.ready(key === null ? 0 : key.key());
            if (value !== null) return new CheckedConstant(this.#data, value);
        }
        throw new Error("Not a materialized constant");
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

    localAccess(): ResultAccess {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "LocalName" && action.kind !== "CatchParameter" && action.kind !== "BindLocal"
                && action.kind !== "DeclareLocal" && action.kind !== "LocalRead"
                && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
                && action.kind !== "InitializeLocal" && action.kind !== "ConditionalLocalWrite"
                && action.kind !== "ReplaceLocal")) throw new Error("Not a local");
        return resultAccess(action.access);
    }

    local(): NodeRef {
        if (this.#role === "StaticArgument") {
            const source = this.#data.bindings.inputSource(this.#node);
            if (source !== null && source.local !== null) return issueCredential(this.#data.refs.node, source.local.index());
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "ArrowParameter" && action.kind !== "ArrowParameterName"
            && action.kind !== "LocalName" && action.kind !== "CatchParameter" && action.kind !== "DeclareLocal" && action.kind !== "BindLocal"
            && action.kind !== "LocalRead" && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
            && action.kind !== "ConditionalLocalWrite" && action.kind !== "InitializeLocal" && action.kind !== "ReplaceLocal")) throw new Error("Not a local binding");
        return issueCredential(this.#data.refs.node, action.local.index());
    }

    indexMode(): "Constant" | "Bounded" | "Dynamic" {
        const action = indexSelection(this.#data.bodies, this.#node);
        if (action.bounded) return "Bounded";
        return elementOrdinal(this.#data.bodies, this.#owner, this.#node, action) === null ? "Dynamic" : "Constant";
    }

    constantIndex(): uint32 {
        const action = indexSelection(this.#data.bodies, this.#node);
        const index = elementOrdinal(this.#data.bodies, this.#owner, this.#node, action);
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
        return projectedType(this.#data, this.#owner, action.storage);
    }

    loopInitializer(): NodeRef | null {
        const syntax = this.#data.bindings.syntax();
        requireLoop(syntax, this.#node);
        const init = syntax.loopInitializer(this.#node);
        return init === null ? null : issueCredential(this.#data.refs.node, init.index());
    }

    loopTest(): NodeRef | null {
        const syntax = this.#data.bindings.syntax();
        requireLoop(syntax, this.#node);
        const test = syntax.loopTest(this.#node);
        return test === null ? null : issueCredential(this.#data.refs.node, test.index());
    }

    loopStep(): NodeRef | null {
        const syntax = this.#data.bindings.syntax();
        requireLoop(syntax, this.#node);
        const step = syntax.loopStep(this.#node);
        return step === null ? null : issueCredential(this.#data.refs.node, step.index());
    }

    loopBody(): NodeRef {
        const syntax = this.#data.bindings.syntax();
        requireLoop(syntax, this.#node);
        return issueCredential(this.#data.refs.node, syntax.loopBody(this.#node).index());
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
        const outcome = action.outcome;
        if (outcome.first) return outcome.second ? "Either" : "Then";
        return outcome.second ? "Else" : "Neither";
    }

    catchReachable(): boolean { return protection(this.#data.bodies, this.#node).catches; }
    finallyReachable(): boolean { return protection(this.#data.bodies, this.#node).finalizes; }
    resumesPendingExit(): boolean { return protection(this.#data.bodies, this.#node).resumes; }
    continuesNormally(): boolean { return protection(this.#data.bodies, this.#node).continues; }

    interfaceDelivery(): CheckedInterfaceDelivery | null {
        const interfaces = this.#data.bodies.interfaces();
        const supply = interfaces.supply(this.#node);
        if (supply === null) return null;
        const witness = interfaces.witness(this.#owner.specialization, this.#node);
        if (witness === null && this.#owner.specialization !== null) return null;
        return new CheckedInterfaceDelivery(this.#data, supply, witness);
    }

    interfaceType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || action.kind !== "MethodCall") throw new Error("Not a method invocation");
        const type = interfaceReceiver(this.#data, this.#owner, action.target.base);
        if (type === null) throw new Error("Not an interface invocation");
        return issueCredential(this.#data.refs.type, type.index());
    }

    endpoint(): InvocationEndpoint {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action !== null && action.kind === "ExternalCall") return "ExternalEndpoint";
        if (action !== null && action.kind === "ValueCall") return "CallableValueEndpoint";
        if (action === null) throw new Error("Not a callable invocation");
        if (action.kind === "MethodCall") {
            if (action.target.bound !== null && this.#owner.specialization === null) return "RequirementEndpoint";
            if (interfaceReceiver(this.#data, this.#owner, action.target.base) !== null) return "InterfaceEndpoint";
        }
        const declaration = sourceDeclaration(action);
        if (declaration === null) throw new Error("Not a callable invocation");
        const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, declaration);
        return entry === null ? "TemplateEndpoint" : "SourceEndpoint";
    }

    requirementHead(): NodeRef | null {
        const method = selectedMethod(this.#data.bodies, this.#node, "Not a method");
        return method.bound === null ? null : issueCredential(this.#data.refs.node, method.bound.index());
    }

    callableAccess(): "Read" | "Mut" { return this.exclusiveCallableCount() === 0 ? "Read" : "Mut"; }

    exclusiveCallableCount(): uint32 { return valueCall(this.#data.bodies, this.#node).exclusiveCount(); }

    exclusiveCallableAt(index: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, valueCall(this.#data.bodies, this.#node).exclusiveAt(index).index());
    }

    receiverAccess(): ReceiverAccess | "Static" {
        if (this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") return "Static";
        if (this.#role === "Requirement" || this.#role === "Method" || this.#role === "MethodTemplate") {
            return receiverAccess(this.#data.headers.receiverAccess(this.#data.bindings.syntax(), this.#owner.declaration));
        }
        const method = selectedMethod(this.#data.bodies, this.#node, "Not a method");
        return method.access === null ? "Static" : receiverAccess(method.access);
    }

    receiver(): NodeRef | null {
        const method = selectedMethod(this.#data.bodies, this.#node, "Not a selected method");
        return method.access === null ? null : issueCredential(this.#data.refs.node, method.base.index());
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
            if (source !== null && source.constant !== null) return issueCredential(this.#data.refs.declaration, source.constant.index());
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
            return issueCredential(this.#data.refs.declaration, functionTarget(this.#data.bodies, this.#node).index());
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const type = this.#data.bindings.sourceType(this.#node);
            if (type === null) throw new Error("Not a source type");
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
            const template = this.#data.headers.callableType(this.#data.bindings.syntax(), this.#owner.declaration);
            return projectedType(this.#data, this.#owner, template);
        }
        const action = this.#data.bodies.actionAt(this.#node);
        const signature = action === null ? null : selectedSignature(action);
        if (signature === null) throw new Error("Not a function or call");
        return projectedType(this.#data, this.#owner, signature);
    }

    callee(): NodeRef {
        if (this.#role !== "ExplicitMove" && this.#role !== "MoveClosure" && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ExternalCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "ResourceBuild" && this.#role !== "ResourceCall" && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return issueCredential(this.#data.refs.node, this.#data.bindings.syntax().child(this.#node, 0).index());
    }

    resourceOperation(): ResourceOperation {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "ResourceCall" && action.kind !== "ResourceTarget")) {
            throw new Error("Not a resource operation");
        }
        const operation = action.kind === "ResourceCall" ? action.target.operation : action.operation;
        if (operation.same(resourceWeaken)) return "Weaken";
        if (operation.same(resourceUpgrade)) return "Upgrade";
        if (operation.same(resourceLock)) return "Lock";
        if (operation.same(resourceLoad)) return "Load";
        if (operation.same(resourceStore)) return "Store";
        throw new Error("Unknown resource operation");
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

    typeArgumentCount(): uint32 {
        const actuals = typeArguments(this.#data.bodies, this.#node);
        return actuals === null ? 0 : actuals.count;
    }

    typeArgument(position: uint32): TypeRef {
        const argumentsList = typeArguments(this.#data.bodies, this.#node);
        if (argumentsList === null) invalidRange("No type arguments");
        return projectedType(this.#data, this.#owner, this.#data.headers.types().substitutionArgument(argumentsList, position));
    }

    argumentCount(): uint32 {
        if (this.#role !== "OperatorCall" && this.#role !== "OperatorUpdate" && this.#role !== "ExplicitMove" && this.#role !== "MoveClosure"
            && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ExternalCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "ResourceBuild" && this.#role !== "ResourceCall" && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return this.#data.bindings.syntax().argumentCount(this.#node);
    }

    captureCount(): uint32 {
        const plan: borrow<CapturePlan | null> = selectedClosure(this.#data.bodies, this.#node).captures;
        return plan === null ? 0 : plan.count();
    }

    captureRoot(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, captureAt(this.#data.bodies, this.#node, position).root.index());
    }

    captureSite(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, captureAt(this.#data.bodies, this.#node, position).site.index());
    }

    captureStorage(position: uint32): TypeRef {
        const selected = this.#data.bodies.actionAt(captureAt(this.#data.bodies, this.#node, position).site);
        if (selected === null) throw new Error("Missing captured place");
        return projectedType(this.#data, this.#owner, captureStorage(selected));
    }

    captureDepth(position: uint32): uint32 { return captureAt(this.#data.bodies, this.#node, position).depth; }

    captureGrant(position: uint32): ReceiverAccess {
        const closure = selectedClosure(this.#data.bodies, this.#node);
        const plan: borrow<CapturePlan | null> = closure.captures;
        if (plan === null) invalidRange("Invalid capture");
        const capture = plan.at(position);
        return closure.moving ? "Owned" : capture.writes ? "Mut" : "Read";
    }

    captureWrites(position: uint32): boolean { return captureAt(this.#data.bodies, this.#node, position).writes; }

    captureUseCount(): uint32 {
        selectedClosure(this.#data.bodies, this.#node);
        return this.#data.bindings.captureCount(this.#node);
    }

    captureOccurrence(position: uint32): NodeRef {
        selectedClosure(this.#data.bodies, this.#node);
        const use = this.#data.bindings.capture(this.#node, position);
        return issueCredential(this.#data.refs.node, use.occurrence.index());
    }

    captureSlot(position: uint32): uint32 {
        const plan: borrow<CapturePlan | null> = selectedClosure(this.#data.bodies, this.#node).captures;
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
        return resultAccess(action.installation);
    }

    fieldAccess(): ResultAccess {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "FieldName" && action.kind !== "FieldRead" && action.kind !== "FieldCopy"
                && action.kind !== "FieldPlace" && action.kind !== "ConditionalFieldWrite"
                && action.kind !== "InitializeField" && action.kind !== "ReplaceField")) throw new Error("Not a field selection");
        const field = this.#data.bindings.definition(action.field);
        return resultAccess(this.#data.headers.loanAccess(this.#data.bindings, this.#data.bindings.syntax().fieldType(field)));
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
        if (action === null || action.kind !== "MethodCall" || !action.target.mutatesReceiver()) throw new Error("Not an exclusive receiver");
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

    reachesSuspension(): boolean { return suspension(this.#data.bodies, this.#node).reached(); }

    liveCount(): uint32 { return suspension(this.#data.bodies, this.#node).count(); }

    liveSource(position: uint32): NodeRef {
        return issueCredential(this.#data.refs.node, suspension(this.#data.bodies, this.#node).at(position).source.index());
    }

    liveRole(position: uint32): "Binding" | "Prepared" {
        return suspension(this.#data.bodies, this.#node).at(position).prepared ? "Prepared" : "Binding";
    }

    releaseKind(): ReleaseKind | null {
        const slot = this.#data.bodies.contextRelease(this.#owner, this.#node);
        return slot === null ? null : releaseName(slot);
    }

    releaseRole(): ReleaseRole {
        const role = requireRelease(this.#data, this.#owner, this.#node).role;
        if (role.binding()) return "Binding";
        if (role.temporary()) return "Temporary";
        if (role.installation()) return "Installation";
        if (role.overwrite()) return "Overwrite";
        throw new Error("Unknown cleanup role");
    }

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
        return argumentAccess(this.#data.headers.types().parameterAccess(signature, slot));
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
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, functionTarget(this.#data.bodies, this.#node));
            if (entry === null) throw new Error("Missing function entry");
            return issueCredential(this.#data.refs.entry, entry.index());
        }
        if ((this.#role !== "Function" && this.#role !== "Constructor"
            && this.#role !== "Method" && this.#role !== "StaticMethod") || this.#owner.entry === null) throw new Error("Not an executable function");
        return issueCredential(this.#data.refs.entry, this.#owner.entry.index());
    }

    parameterPosition(): uint32 | null { return this.#data.bodies.parameterAt(this.#node); }

    type(): TypeRef {
        if (this.#role === "Interface") {
            const template = this.#data.headers.declaredType(this.#data.bindings.syntax(), this.#owner.declaration);
            return projectedType(this.#data, this.#owner, template);
        }
        if (this.#role === "Requirement" || this.#role === "ExternalFunction" || this.#role === "Function" || this.#role === "FunctionTemplate"
            || this.#role === "Constructor" || this.#role === "ConstructorTemplate"
            || this.#role === "Method" || this.#role === "MethodTemplate"
            || this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") throw new Error("Use callableType for functions");
        const type = this.#data.bodies.actionTypeAt(this.#node) ?? this.#data.headers.typeAt(this.#node);
        if (type === null) throw new Error("Expected a typed use");
        return projectedType(this.#data, this.#owner, type);
    }

    scope(): ScopeRef {
        if ((this.#role !== "Block" && !this.#data.bindings.syntax().kind(this.#node).same(formFor)) || this.#owner.inventory === null) {
            throw new Error("Not a lexical scope");
        }
        return issueCredential(this.#data.refs.scope, this.#data.bindings.scopeOf(this.#node).index());
    }
}
