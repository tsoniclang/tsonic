import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ConversionRule, ResourceOperation, UseKind, BranchOutcome, NumericOperator, ArithmeticPolicy,
    ReceiverAccess, InvocationEndpoint, ReleaseRole, IndexMode, CallableAccess, CallReceiver, PlacePart, LiveRole, CallArgument } from "../platform/vocabulary.js";
export type { ConversionRule, ResourceOperation, UseKind, BranchOutcome, NumericOperator, ArithmeticPolicy,
    InvocationEndpoint } from "../platform/vocabulary.js";
import { scalarConstant } from "../types/value.js";
import { kindInterface } from "../model/type-kinds.js";
import { numericName, type NumericKind } from "../model/type-names.js";
import { actAbsence, actAcknowledgement, actAndThen, actArithmetic, actArrayName, actArrayTarget, actArrowParameter,
    actArrowParameterName, actAwait, actBindLocal, actBranch, actBreak, actCatch, actCatchParameter, actCheckOverflow,
    actClassQualifier, actClosure, actCoalesce, actCompound, actComptime, actComptimeTarget, actConditional,
    actConditionalFieldWrite, actConditionalLocalWrite, actConditionalParameterWrite, actConstantRead, actConstruct,
    actConstructorName, actConstructorTarget, actContinue, actConversionTarget, actConvert, actCopyTarget,
    actDeclareLocal, actDiscard, actEqual, actExplicitCopy, actExplicitMove, actExternalCall, actExternalTarget,
    actExternalValue, actFalse, actFieldCopy, actFieldName, actFieldPlace, actFieldRead, actFinFactory,
    actFinFactoryName, actFinFrom, actFinQualifier, actFinally, actFixedArrayElements, actFixedArrayZero,
    actFunctionTarget, actFunctionValue, actGroup, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField,
    actInitializeLocal, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalName, actLocalPlace,
    actLocalRead, actMethodCall, actMethodName, actMethodTarget, actModuleConstant, actMoveClosure, actMoveTarget,
    actNot, actNotEqual, actNumeric, actOperationName, actOperatorCall, actOperatorUpdate, actOrElse,
    actOverflowTarget, actParameterCopy, actParameterPlace, actParameterRead, actPatternTarget, actPayloadCopy,
    actPayloadName, actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy, actReplaceField, actReplaceIndex,
    actReplaceLocal, actReplaceParameter, actReplacePayload, actResourceBuild, actResourceCall,
    actResourceConstructor, actResourceName, actResourceTarget, actReturn, actSourceCall, actStaticArgument,
    actStaticRead, actString, actThrow, actTrue, actTry, actTypeName, actTypeTest, actUnsafe, actUnsafeTarget,
    actValueCall, actYield } from "../check/action-kinds.js";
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
import { argumentAccess, resultAccess, type ResultAccess } from "./observations.js";
import { CheckedConstant } from "./constant.js";
import type { Bodies, CheckedContext } from "../check/contexts.js";
import type { Capture, CapturePlan } from "../check/environment.js";
import type { ReleaseSlot } from "../check/release.js";
import { type ReleaseKind, releaseName } from "./exits.js";
import { type Closure, type MethodSelection, type Suspension, type Protection, type IndexSelection, resourceWeaken, resourceUpgrade, resourceLock, resourceLoad, resourceStore, selectedSignature, selectedTypeArguments, sourceDeclaration, type ValueCall } from "../check/operations.js";
import { convertPreserve, convertIntegerModulo, convertRoundInteger, convertTruncateOrFault, convertRoundFloat } from "../model/core.js";
import { instanceKey, type ContextId, type DeclarationId, type NodeId, type TypeId, type WitnessId } from "../model/ids.js";
import { type ArithmeticPolicy as ArithmeticPolicyKey, type NumericOperator as NumericOperatorKey, opAdd, opSubtract,
    opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual,
    opGreater, opGreaterEqual, opPositive, opNegate, opComplement, modeExact, modeWrapping, modeChecked, modeIEEE }
    from "../model/operators.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import type { PassingMode, Environment } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export function useKind(bodies: Bodies, site: NodeId, context: ContextId): UseKind | null {
    const role = bodies.headerAt(site, context);
    if (role === null) {
        const action = bodies.actionIn(site, context);
        if (action === null) return null;
        if (action.kind.between(actStaticRead, actCoalesce)) {
            if (action.kind.same(actStaticRead)) return "StaticRead";
            if (action.kind.same(actComptimeTarget)) return "ComptimeTarget";
            if (action.kind.same(actComptime)) return "Comptime";
            if (action.kind.same(actModuleConstant)) return "ModuleConstant";
            if (action.kind.same(actConstantRead)) return "ConstantRead";
            if (action.kind.same(actBreak)) return "Break";
            if (action.kind.same(actContinue)) return "Continue";
            if (action.kind.same(actClassQualifier)) return "ClassQualifier";
            if (action.kind.same(actOperatorCall)) return "OperatorCall";
            if (action.kind.same(actOperatorUpdate)) return "OperatorUpdate";
            if (action.kind.same(actCoalesce)) return "Coalesce";
        } else if (action.kind.between(actConditional, actPayloadRead)) {
            if (action.kind.same(actConditional)) return "Conditional";
            if (action.kind.same(actAndThen)) return "AndThen";
            if (action.kind.same(actOrElse)) return "OrElse";
            if (action.kind.same(actTypeTest)) return "TypeTest";
            if (action.kind.same(actPatternTarget)) return "PatternTarget";
            if (action.kind.same(actAwait)) return "Await";
            if (action.kind.same(actYield)) return "Yield";
            if (action.kind.same(actResourceBuild)) return "ResourceBuild";
            if (action.kind.same(actResourceTarget)) return "ResourceTarget";
            if (action.kind.same(actResourceCall)) return "ResourceCall";
            if (action.kind.same(actPayloadRead)) return "PayloadRead";
        } else if (action.kind.between(actPayloadPlace, actBranch)) {
            if (action.kind.same(actPayloadPlace)) return "PayloadPlace";
            if (action.kind.same(actPayloadCopy)) return "PayloadCopy";
            if (action.kind.same(actFixedArrayZero)) return "FixedArrayZero";
            if (action.kind.same(actFixedArrayElements)) return "FixedArrayElements";
            if (action.kind.same(actArrayName)) return "ArrayName";
            if (action.kind.same(actArrayTarget)) return "ArrayTarget";
            if (action.kind.same(actFinQualifier)) return "FinQualifier";
            if (action.kind.same(actFinFactoryName)) return "FinFactoryName";
            if (action.kind.same(actFinFactory)) return "FinFactory";
            if (action.kind.same(actFinFrom)) return "FinFrom";
            if (action.kind.same(actBranch)) return "Branch";
        } else if (action.kind.between(actTry, actLocalRead)) {
            if (action.kind.same(actTry)) return "Try";
            if (action.kind.same(actCopyTarget)) return "CopyTarget";
            if (action.kind.same(actExplicitCopy)) return "ExplicitCopy";
            if (action.kind.same(actMoveTarget)) return "MoveTarget";
            if (action.kind.same(actExplicitMove)) return "ExplicitMove";
            if (action.kind.same(actCatchParameter)) return "CatchParameter";
            if (action.kind.same(actConditionalLocalWrite)) return "ConditionalLocalWrite";
            if (action.kind.same(actLocalName)) return "LocalName";
            if (action.kind.same(actDeclareLocal)) return "DeclareLocal";
            if (action.kind.same(actBindLocal)) return "BindLocal";
            if (action.kind.same(actLocalRead)) return "LocalRead";
        } else if (action.kind.between(actLocalCopy, actInitializeField)) {
            if (action.kind.same(actLocalCopy)) return "LocalCopy";
            if (action.kind.same(actLocalPlace)) return "LocalPlace";
            if (action.kind.same(actInitializeLocal)) return "InitializeLocal";
            if (action.kind.same(actReplaceLocal)) return "ReplaceLocal";
            if (action.kind.same(actMethodCall)) return "MethodCall";
            if (action.kind.same(actMethodTarget)) return "MethodTarget";
            if (action.kind.same(actMethodName)) return "MethodName";
            if (action.kind.same(actConstruct)) return "Construct";
            if (action.kind.same(actConditionalFieldWrite)) return "ConditionalFieldWrite";
            if (action.kind.same(actFieldName)) return "FieldName";
            if (action.kind.same(actInitializeField)) return "InitializeField";
        } else if (action.kind.between(actReplaceField, actCheckOverflow)) {
            if (action.kind.same(actReplaceField)) return "ReplaceField";
            if (action.kind.same(actIndexRead)) return "IndexRead";
            if (action.kind.same(actIndexCopy)) return "IndexCopy";
            if (action.kind.same(actIndexPlace)) return "IndexPlace";
            if (action.kind.same(actFieldRead)) return "FieldRead";
            if (action.kind.same(actFieldCopy)) return "FieldCopy";
            if (action.kind.same(actFieldPlace)) return "FieldPlace";
            if (action.kind.same(actArithmetic)) return "Arithmetic";
            if (action.kind.same(actCompound)) return "Compound";
            if (action.kind.same(actOverflowTarget)) return "OverflowTarget";
            if (action.kind.same(actCheckOverflow)) return "CheckOverflow";
        } else if (action.kind.between(actNumeric, actReplaceIndex)) {
            if (action.kind.same(actNumeric)) return "Numeric";
            if (action.kind.same(actThrow)) return "Throw";
            if (action.kind.same(actCatch)) return "Catch";
            if (action.kind.same(actFinally)) return "Finally";
            if (action.kind.same(actResourceName)) return "ResourceName";
            if (action.kind.same(actResourceConstructor)) return "ResourceConstructor";
            if (action.kind.same(actOperationName)) return "OperationName";
            if (action.kind.same(actPayloadName)) return "PayloadName";
            if (action.kind.same(actReplacePayload)) return "ReplacePayload";
            if (action.kind.same(actAcknowledgement)) return "Acknowledgement";
            if (action.kind.same(actReplaceIndex)) return "ReplaceIndex";
        } else if (action.kind.between(actTypeName, actAbsence)) {
            if (action.kind.same(actTypeName)) return "TypeName";
            if (action.kind.same(actStaticArgument)) return "StaticArgument";
            if (action.kind.same(actReceiverCopy)) return "ReceiverCopy";
            if (action.kind.same(actReceiver)) return "Receiver";
            if (action.kind.same(actConstructorTarget)) return "ConstructorTarget";
            if (action.kind.same(actConstructorName)) return "ConstructorName";
            if (action.kind.same(actLiteralSign)) return "LiteralSign";
            if (action.kind.same(actTrue)) return "True";
            if (action.kind.same(actFalse)) return "False";
            if (action.kind.same(actString)) return "String";
            if (action.kind.same(actAbsence)) return "Absence";
        } else if (action.kind.between(actGroup, actConditionalParameterWrite)) {
            if (action.kind.same(actGroup)) return "Group";
            if (action.kind.same(actNot)) return "Not";
            if (action.kind.same(actEqual)) return "Equal";
            if (action.kind.same(actNotEqual)) return "NotEqual";
            if (action.kind.same(actReturn)) return "Return";
            if (action.kind.same(actDiscard)) return "Discard";
            if (action.kind.same(actParameterRead)) return "ParameterRead";
            if (action.kind.same(actParameterCopy)) return "ParameterCopy";
            if (action.kind.same(actParameterPlace)) return "ParameterPlace";
            if (action.kind.same(actInitializeParameter)) return "InitializeParameter";
            if (action.kind.same(actConditionalParameterWrite)) return "ConditionalParameterWrite";
        } else if (action.kind.between(actReplaceParameter, actConversionTarget)) {
            if (action.kind.same(actReplaceParameter)) return "ReplaceParameter";
            if (action.kind.same(actExternalValue)) return "ExternalValue";
            if (action.kind.same(actExternalTarget)) return "ExternalTarget";
            if (action.kind.same(actFunctionValue)) return "FunctionValue";
            if (action.kind.same(actFunctionTarget)) return "FunctionTarget";
            if (action.kind.same(actSourceCall)) return "SourceCall";
            if (action.kind.same(actExternalCall)) return "ExternalCall";
            if (action.kind.same(actUnsafe)) return "Unsafe";
            if (action.kind.same(actUnsafeTarget)) return "UnsafeTarget";
            if (action.kind.same(actValueCall)) return "ValueCall";
            if (action.kind.same(actConversionTarget)) return "ConversionTarget";
        } else if (action.kind.between(actConvert, actMoveClosure)) {
            if (action.kind.same(actConvert)) return "Convert";
            if (action.kind.same(actArrowParameter)) return "ArrowParameter";
            if (action.kind.same(actArrowParameterName)) return "ArrowParameterName";
            if (action.kind.same(actClosure)) return "Closure";
            if (action.kind.same(actMoveClosure)) return "MoveClosure";
        }
        throw new Error("Invalid checked operation");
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

function modeName(key: ArithmeticPolicyKey): ArithmeticPolicy {
    if (key.same(modeExact)) return "Exact";
    if (key.same(modeWrapping)) return "Wrapping";
    if (key.same(modeChecked)) return "Checked";
    if (key.same(modeIEEE)) return "IEEE";
    throw new Error("Unexpected ArithmeticPolicy");
}

function receiverAccess(mode: PassingMode): ReceiverAccess {
    if (mode.read()) return "Read";
    if (mode.mutable()) return "Mut";
    if (mode.owned()) return "Owned";
    throw new Error("Unknown receiver access");
}

class CheckedInterfaceDeliveryFields {
    readonly data: borrow<ProgramData>;
    readonly supply: InterfaceSupply;
    readonly witness: WitnessId | null;

    constructor(data: ProgramData, supply: owned<InterfaceSupply>, witness: owned<WitnessId | null>) {
        this.data = data;
        if (witness === null) {
            this.supply = supply;
        } else {
            const table = data.bodies.interfaces().table(witness);
            this.supply = new InterfaceSupply(supply.site, table.source, table.destination, table.head, supply.access);
        }
        this.witness = witness;
    }
}

export class CheckedInterfaceDelivery {
    private readonly slot: PrivateRecord<CheckedInterfaceDeliveryFields>;

    constructor(data: ProgramData, supply: owned<InterfaceSupply>, witness: owned<WitnessId | null>) {
        this.slot = storeRecord("CheckedInterfaceDelivery", new CheckedInterfaceDeliveryFields(data,
            supply, witness));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    sourceType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.type, view.supply.source.index());
    }
    interfaceType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.type, view.supply.destination.index());
    }
    claimHead(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        return issueCredential(view.data.refs.node, view.supply.head.index());
    }
    access(): ReceiverAccess {
        return receiverAccess(readRecord(this, this.slot, "CheckedInterfaceDelivery").supply.access);
    }
    closed(): boolean { return readRecord(this, this.slot, "CheckedInterfaceDelivery").witness !== null; }

    slotCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        return view.data.bodies.interfaces().table(view.witness).count();
    }

    requirementAt(slot: owned<uint32>): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        return issueCredential(view.data.refs.declaration, view.data.bodies.interfaces().table(view.witness).at(slot).requirement.index());
    }

    implementationAt(slot: owned<uint32>): EntryRef {
        const view = readRecord(this, this.slot, "CheckedInterfaceDelivery");
        if (view.witness === null) throw new Error("Open interface delivery");
        const target = view.data.bodies.interfaces().table(view.witness).at(slot).target;
        return issueCredential(view.data.refs.entry, view.data.bodies.targetEntry(target).index());
    }
}

function functionTarget(bodies: Bodies, node: owned<NodeId>): DeclarationId {
    const action = bodies.actionAt(node);
    if (action !== null && (action.kind.same(actExternalCall) || action.kind.same(actSourceCall))) return bodies.ops.functionTarget(action).declaration;
    if (action === null || (!action.kind.same(actFunctionValue) && !action.kind.same(actFunctionTarget)
            && !action.kind.same(actExternalValue) && !action.kind.same(actExternalTarget))) throw new Error("Not a source function");
    return bodies.ops.named.get(action).declaration;
}

function indexSelection(bodies: Bodies, node: owned<NodeId>): borrow<IndexSelection> {
    const action = bodies.actionAt(node);
    if (action === null || (!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace))) {
        throw new Error("Not an element selection");
    }
    return bodies.ops.index.get(action);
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
    if (action === null || !action.kind.same(actTry)) throw new Error("Not a protected region");
    return bodies.ops.protection.get(action);
}

function valueCall(bodies: Bodies, node: owned<NodeId>): borrow<ValueCall> {
    const action = bodies.actionAt(node);
    if (action === null || !action.kind.same(actValueCall)) throw new Error("Not a callable value invocation");
    return bodies.ops.valueCall.get(action);
}

function typeArguments(bodies: Bodies, node: owned<NodeId>): Environment | null {
    const action = bodies.actionAt(node);
    if (action === null) throw new Error("No named selection");
    return selectedTypeArguments(bodies.ops, action);
}

function selectedMethod(bodies: Bodies, node: owned<NodeId>, message: owned<string>): borrow<MethodSelection> {
    const action = bodies.actionAt(node);
    if (action !== null && action.kind.same(actMethodCall)) return bodies.ops.methodCall.get(action).target;
    if (action !== null && (action.kind.same(actMethodTarget) || action.kind.same(actMethodName))) return bodies.ops.method.get(action);
    throw new Error(message);
}

function selectedClosure(bodies: Bodies, node: owned<NodeId>): borrow<Closure> {
    const action = bodies.actionAt(node);
    if (action === null || !action.kind.same(actClosure)) throw new Error("Not an arrow");
    return bodies.ops.closure.get(action);
}

function captureAt(bodies: Bodies, node: owned<NodeId>, position: owned<uint32>): borrow<Capture> {
    const plan: borrow<CapturePlan | null> = selectedClosure(bodies, node).captures;
    if (plan === null) invalidRange("Invalid capture");
    return plan.at(position);
}

function suspension(bodies: Bodies, node: owned<NodeId>): borrow<Suspension> {
    const operation = bodies.actionAt(node);
    if (operation === null || (!operation.kind.same(actAwait) && !operation.kind.same(actYield))) throw new Error("Not a suspension");
    return bodies.ops.suspension.get(operation);
}

function projectedType(data: ProgramData, owner: owned<CheckedContext>, template: owned<TypeId>): TypeRef {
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
    return types.kind(type).same(kindInterface) ? type : null;
}

function requireRelease(data: ProgramData, owner: CheckedContext, node: NodeId): ReleaseSlot {
    const slot = data.bodies.contextRelease(owner, node);
    if (slot === null) throw new Error("Not a release site");
    return slot;
}

class CheckedUseFields {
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
        return issueCredential(view.data.refs.node, view.node.index());
    }
    context(): ContextRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.context, view.context.index());
    }

    core(): CoreRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "OperatorKey" || view.role === "OperatorBase") {
            const group = view.data.bindings.operatorMethod(view.owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return issueCredential(view.data.refs.core, group.tablePosition);
        }
        if (view.role === "Decorator" || view.role === "DecoratorName") {
            const role = view.data.bindings.decorator(view.owner.declaration);
            if (role === null) throw new Error("Missing decorator");
            return issueCredential(view.data.refs.core, role.id.position);
        }
        if (view.role === "TypeName" || view.role === "TypeHead") {
            const binding = view.data.bindings.coreType(view.node);
            return binding !== null ? issueCredential(view.data.refs.core, binding.id.position) : null;
        }
        const action = view.data.bodies.actionAt(view.node);
        if (action === null) return null;
        if (action.kind.same(actFixedArrayElements) || action.kind.same(actFixedArrayZero)
            || action.kind.same(actArrayTarget) || action.kind.same(actArrayName) || action.kind.same(actFinFactory)
            || action.kind.same(actFinQualifier) || action.kind.same(actFinFactoryName)) {
            return issueCredential(view.data.refs.core, view.data.bodies.ops.collectionOf(action).position);
        }
        if (action.kind.same(actResourceBuild)) return issueCredential(view.data.refs.core, view.data.bodies.ops.resource.get(action).resource.position);
        if (action.kind.same(actFinFrom)) return issueCredential(view.data.refs.core, view.data.bodies.ops.finFrom.get(action).target.collection.position);
        if (action.kind.same(actCheckOverflow) || action.kind.same(actOverflowTarget)) {
            return issueCredential(view.data.refs.core, view.data.bodies.ops.overflow.get(action).scope.position);
        }
        if (action.kind.same(actUnsafe) || action.kind.same(actUnsafeTarget) || action.kind.same(actComptimeTarget)
            || action.kind.same(actPatternTarget) || action.kind.same(actCopyTarget) || action.kind.same(actMoveTarget)) {
            return issueCredential(view.data.refs.core, view.data.bodies.ops.coreOperation(action).position);
        }
        if (action.kind.same(actComptime) || action.kind.same(actTypeTest) || action.kind.same(actExplicitCopy)
            || action.kind.same(actExplicitMove) || action.kind.same(actMoveClosure)) {
            return issueCredential(view.data.refs.core, view.data.bodies.ops.coreOperation(action).position);
        }
        if (action.kind.same(actConvert)) return issueCredential(view.data.refs.core, view.data.bodies.ops.conversion.get(action).target.scalar.position);
        if (action.kind.same(actConversionTarget)) return issueCredential(view.data.refs.core, view.data.bodies.ops.conversionTarget.get(action).scalar.position);
        return null;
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
        return issueCredential(view.data.refs.type, partition.matched.index());
    }

    remainingType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actTypeTest)) throw new Error("Not a type test");
        const key = view.owner.specialization;
        const partition = key === null ? view.data.bodies.ops.test.get(action).partition : view.data.bodies.instance(key).partition(view.node);
        return issueCredential(view.data.refs.type, partition.remaining.index());
    }

    patternType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action !== null && action.kind.same(actTypeTest)) return projectedType(view.data, view.owner, view.data.bodies.ops.test.get(action).target.pattern);
        if (action === null || !action.kind.same(actPatternTarget)) throw new Error("Not a type test");
        return projectedType(view.data, view.owner, view.data.bodies.ops.patternTarget.get(action).pattern);
    }

    operator(): NumericOperator {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "OperatorKey") {
            const group = view.data.bindings.operatorMethod(view.owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return operatorName(group.slot.operation);
        }
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actOperatorCall) && !action.kind.same(actOperatorUpdate)
            && !action.kind.same(actArithmetic) && !action.kind.same(actCompound))) throw new Error("Not arithmetic");
        return operatorName(view.data.bodies.ops.operatorOf(action));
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
        return issueCredential(view.data.refs.type, view.data.bodies.ops.staticRead.get(action).variable.index());
    }

    constant(): CheckedConstant {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        const key = view.owner.specialization;
        if (action !== null && action.kind.same(actStaticRead) && key !== null) {
            const types = view.data.headers.types();
            const instance = view.data.bodies.instance(key);
            const variable = view.data.bodies.ops.staticRead.get(action).variable;
            return new CheckedConstant(view.data, scalarConstant(types.staticValue(instance.type(types, variable))));
        }
        if (action !== null && action.kind.same(actModuleConstant)) {
            return new CheckedConstant(view.data, view.data.bodies.ops.constant.get(action).value);
        }
        if (action !== null && action.kind.same(actConstantRead)) {
            const definition = view.data.bodies.actionAt(view.data.bodies.ops.constantRead.get(action).definition);
            if (definition === null || !definition.kind.same(actModuleConstant)) throw new Error("Missing module constant");
            return new CheckedConstant(view.data, view.data.bodies.ops.constant.get(definition).value);
        }
        if (action !== null && action.kind.same(actComptime)) {
            const value = view.data.bodies.ops.comptime.get(action).ready(instanceKey(key));
            if (value !== null) return new CheckedConstant(view.data, value);
        }
        throw new Error("Not a materialized constant");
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actConvert)) throw new Error("Not a conversion");
        const rule = view.data.bodies.ops.conversion.get(action).target.rule;
        if (rule.same(convertPreserve)) return "Preserve";
        if (rule.same(convertIntegerModulo)) return "IntegerModulo";
        if (rule.same(convertRoundInteger)) return "RoundInteger";
        if (rule.same(convertTruncateOrFault)) return "TruncateOrFault";
        if (rule.same(convertRoundFloat)) return "RoundFloat";
        throw new Error("Unknown conversion rule");
    }

    localAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actLocalName) && !action.kind.same(actCatchParameter) && !action.kind.same(actBindLocal)
                && !action.kind.same(actDeclareLocal) && !action.kind.same(actLocalRead)
                && !action.kind.same(actLocalCopy) && !action.kind.same(actLocalPlace)
                && !action.kind.same(actInitializeLocal) && !action.kind.same(actConditionalLocalWrite)
                && !action.kind.same(actReplaceLocal))) throw new Error("Not a local");
        return resultAccess(view.data.bodies.ops.local.get(action).access);
    }

    local(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "StaticArgument") {
            const source = view.data.bindings.inputSource(view.node);
            if (source !== null && source.local !== null) return issueCredential(view.data.refs.node, source.local.index());
        }
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actArrowParameter) && !action.kind.same(actArrowParameterName)
            && !action.kind.same(actLocalName) && !action.kind.same(actCatchParameter) && !action.kind.same(actDeclareLocal) && !action.kind.same(actBindLocal)
            && !action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy) && !action.kind.same(actLocalPlace)
            && !action.kind.same(actConditionalLocalWrite) && !action.kind.same(actInitializeLocal) && !action.kind.same(actReplaceLocal))) throw new Error("Not a local binding");
        return issueCredential(view.data.refs.node, view.data.bodies.ops.localOf(action).index());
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy) && !action.kind.same(actLocalPlace)
                && !action.kind.same(actParameterRead) && !action.kind.same(actParameterCopy)
                && !action.kind.same(actParameterPlace) && !action.kind.same(actFieldRead)
                && !action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy)
                && !action.kind.same(actPayloadPlace) && !action.kind.same(actIndexRead)
                && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace)
                && !action.kind.same(actFieldCopy) && !action.kind.same(actFieldPlace))) throw new Error("Not a storage access");
        return projectedType(view.data, view.owner, view.data.bodies.ops.storageOf(action));
    }

    loopInitializer(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const init = syntax.loopInitializer(view.node);
        return init === null ? null : issueCredential(view.data.refs.node, init.index());
    }

    loopTest(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const test = syntax.loopTest(view.node);
        return test === null ? null : issueCredential(view.data.refs.node, test.index());
    }

    loopStep(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        const step = syntax.loopStep(view.node);
        return step === null ? null : issueCredential(view.data.refs.node, step.index());
    }

    loopBody(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const syntax = view.data.bindings.syntax();
        requireLoop(syntax, view.node);
        return issueCredential(view.data.refs.node, syntax.loopBody(view.node).index());
    }

    jumpTarget(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actBreak) && !action.kind.same(actContinue))) throw new Error("Not a loop transfer");
        return issueCredential(view.data.refs.node, view.data.bodies.ops.jump.get(action).target.index());
    }

    branchOutcome(): BranchOutcome {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actBranch) && !action.kind.same(actConditional) && !action.kind.same(actCoalesce)
                && !action.kind.same(actAndThen) && !action.kind.same(actOrElse))) {
            throw new Error("Not a branch");
        }
        const outcome = view.data.bodies.ops.outcomeOf(action);
        if (outcome.first) return outcome.second ? "Either" : "Then";
        return outcome.second ? "Else" : "Neither";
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actMethodCall)) throw new Error("Not a method invocation");
        const type = interfaceReceiver(view.data, view.owner, view.data.bodies.ops.methodCall.get(action).target.base);
        if (type === null) throw new Error("Not an interface invocation");
        return issueCredential(view.data.refs.type, type.index());
    }

    endpoint(): InvocationEndpoint {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action !== null && action.kind.same(actExternalCall)) return "ExternalEndpoint";
        if (action !== null && action.kind.same(actValueCall)) return "CallableValueEndpoint";
        if (action === null) throw new Error("Not a callable invocation");
        if (action.kind.same(actMethodCall)) {
            if (view.data.bodies.ops.methodCall.get(action).target.bound !== null && view.owner.specialization === null) return "RequirementEndpoint";
            if (interfaceReceiver(view.data, view.owner, view.data.bodies.ops.methodCall.get(action).target.base) !== null) return "InterfaceEndpoint";
        }
        const declaration = sourceDeclaration(view.data.bodies.ops, action);
        if (declaration === null) throw new Error("Not a callable invocation");
        const entry = view.data.bodies.selectedEntry(view.node, view.owner, declaration);
        return entry === null ? "TemplateEndpoint" : "SourceEndpoint";
    }

    requirementHead(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const method = selectedMethod(view.data.bodies, view.node, "Not a method");
        return method.bound === null ? null : issueCredential(view.data.refs.node, method.bound.index());
    }

    callableAccess(): CallableAccess { return this.exclusiveCallableCount() === 0 ? "Read" : "Mut"; }

    exclusiveCallableCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        return valueCall(view.data.bodies, view.node).exclusiveCount();
    }

    exclusiveCallableAt(index: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, valueCall(view.data.bodies, view.node).exclusiveAt(index).index());
    }

    receiverAccess(): CallReceiver {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "StaticMethod" || view.role === "StaticMethodTemplate") return "Static";
        if (view.role === "Requirement" || view.role === "Method" || view.role === "MethodTemplate") {
            return receiverAccess(view.data.headers.receiverAccess(view.data.bindings.syntax(), view.owner.declaration));
        }
        const method = selectedMethod(view.data.bodies, view.node, "Not a method");
        return method.access === null ? "Static" : receiverAccess(method.access);
    }

    receiver(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const method = selectedMethod(view.data.bodies, view.node, "Not a selected method");
        return method.access === null ? null : issueCredential(view.data.refs.node, method.base.index());
    }

    initializer(): DeclarationRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action !== null && (action.kind.same(actResourceBuild) || action.kind.same(actFixedArrayZero)
                || action.kind.same(actFixedArrayElements))) return null;
        if (action === null || !action.kind.same(actConstruct)) throw new Error("Not a construction");
        const initializer = view.data.bodies.ops.construction.get(action).initializer;
        return initializer === null ? null : issueCredential(view.data.refs.declaration, initializer.declaration.index());
    }

    declaration(): DeclarationRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "StaticArgument") {
            const source = view.data.bindings.inputSource(view.node);
            if (source !== null && source.constant !== null) return issueCredential(view.data.refs.declaration, source.constant.index());
        }
        const decision = view.data.bodies.actionAt(view.node);
        if (decision !== null && (decision.kind.same(actConstantRead) || decision.kind.same(actOperatorCall)
                || decision.kind.same(actOperatorUpdate))) {
            const id = decision.kind.same(actConstantRead) ? view.data.bodies.ops.constantRead.get(decision).declaration
                : view.data.bodies.ops.slot.get(decision).declaration;
            return issueCredential(view.data.refs.declaration, id.index());
        }
        if (decision !== null && (decision.kind.same(actFieldName) || decision.kind.same(actFieldRead) || decision.kind.same(actFieldCopy)
                || decision.kind.same(actFieldPlace) || decision.kind.same(actConditionalFieldWrite)
                || decision.kind.same(actInitializeField) || decision.kind.same(actReplaceField))) {
            return issueCredential(view.data.refs.declaration, view.data.bodies.ops.fieldOf(decision).index());
        }
        if (decision !== null && (decision.kind.same(actMethodCall) || decision.kind.same(actMethodTarget)
                || decision.kind.same(actMethodName))) {
            const selected = decision.kind.same(actMethodCall) ? view.data.bodies.ops.methodCall.get(decision).target : view.data.bodies.ops.method.get(decision);
            return issueCredential(view.data.refs.declaration, selected.declaration.index());
        }
        if (decision !== null && decision.kind.same(actClassQualifier)) return issueCredential(view.data.refs.declaration, view.data.bodies.ops.qualifier.get(decision).declaration.index());
        if (view.role === "Construct" || view.role === "ConstructorTarget" || view.role === "ConstructorName") {
            if (decision === null) throw new Error("Missing construction");
            const owner = view.data.headers.types().nominalOwner(decision.type);
            return issueCredential(view.data.refs.declaration, owner.index());
        }
        if (view.role === "FunctionValue" || view.role === "FunctionTarget" || view.role === "SourceCall"
            || view.role === "ExternalValue" || view.role === "ExternalTarget" || view.role === "ExternalCall") {
            return issueCredential(view.data.refs.declaration, functionTarget(view.data.bodies, view.node).index());
        }
        if (view.role === "TypeName" || view.role === "TypeHead") {
            const type = view.data.bindings.sourceType(view.node);
            if (type === null) throw new Error("Not a source type");
            return issueCredential(view.data.refs.declaration, type.owner.index());
        }
        if (view.role !== "ModuleConstant" && view.role !== "ExternalFunction" && view.role !== "Requirement" && view.role !== "Interface"
            && view.role !== "Method" && view.role !== "StaticMethod" && view.role !== "MethodTemplate"
            && view.role !== "StaticMethodTemplate" && view.role !== "Field" && view.role !== "Constructor" && view.role !== "ConstructorTemplate"
            && view.role !== "Class" && view.role !== "Function" && view.role !== "FunctionTemplate" && view.role !== "DefiningName" && view.role !== "TypeAlias"
            && view.role !== "TypeParameters" && view.role !== "TypeParameter" && view.role !== "TypeParameterName") {
            throw new Error("Not a declaration use");
        }
        return issueCredential(view.data.refs.declaration, view.owner.declaration.index());
    }

    callableType(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "Requirement" || view.role === "ExternalFunction" || view.role === "Function" || view.role === "FunctionTemplate"
            || view.role === "Constructor" || view.role === "ConstructorTemplate"
            || view.role === "Method" || view.role === "MethodTemplate"
            || view.role === "StaticMethod" || view.role === "StaticMethodTemplate") {
            const template = view.data.headers.callableType(view.data.bindings.syntax(), view.owner.declaration);
            return projectedType(view.data, view.owner, template);
        }
        const action = view.data.bodies.actionAt(view.node);
        const signature = action === null ? null : selectedSignature(view.data.bodies.ops, action);
        if (signature === null) throw new Error("Not a function or call");
        return projectedType(view.data, view.owner, signature);
    }

    callee(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role !== "ExplicitMove" && view.role !== "MoveClosure" && view.role !== "MethodCall" && view.role !== "SourceCall" && view.role !== "ExternalCall" && view.role !== "ValueCall" && view.role !== "TypeTest" && view.role !== "ExplicitCopy" && view.role !== "Convert"
            && view.role !== "Construct" && view.role !== "FixedArrayZero" && view.role !== "FixedArrayElements"
            && view.role !== "ResourceBuild" && view.role !== "ResourceCall" && view.role !== "FinFrom") throw new Error("Not an invocation");
        return issueCredential(view.data.refs.node, view.data.bindings.syntax().child(view.node, 0).index());
    }

    resourceOperation(): ResourceOperation {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actResourceCall) && !action.kind.same(actResourceTarget))) {
            throw new Error("Not a resource operation");
        }
        const operation = action.kind.same(actResourceCall) ? view.data.bodies.ops.resourceCall.get(action).target.operation : view.data.bodies.ops.resourceTarget.get(action).operation;
        if (operation.same(resourceWeaken)) return "Weaken";
        if (operation.same(resourceUpgrade)) return "Upgrade";
        if (operation.same(resourceLock)) return "Lock";
        if (operation.same(resourceLoad)) return "Load";
        if (operation.same(resourceStore)) return "Store";
        throw new Error("Unknown resource operation");
    }

    payloadGuard(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy) && !action.kind.same(actPayloadPlace))) {
            throw new Error("Not a payload projection");
        }
        const guard = view.data.bodies.ops.payload.get(action).guard;
        return guard === null ? null : issueCredential(view.data.refs.node, guard.index());
    }

    acknowledgement(): NodeRef | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actExternalCall)) throw new Error("Not an external call");
        const acknowledgement = view.data.bodies.ops.externalCall.get(action).acknowledgement;
        return acknowledgement === null ? null : issueCredential(view.data.refs.node, acknowledgement.index());
    }

    typeArgumentCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const actuals = typeArguments(view.data.bodies, view.node);
        return actuals === null ? 0 : actuals.count;
    }

    typeArgument(position: owned<uint32>): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const argumentsList = typeArguments(view.data.bodies, view.node);
        if (argumentsList === null) invalidRange("No type arguments");
        return projectedType(view.data, view.owner, view.data.headers.types().substitutionArgument(argumentsList, position));
    }

    argumentCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role !== "OperatorCall" && view.role !== "OperatorUpdate" && view.role !== "ExplicitMove" && view.role !== "MoveClosure"
            && view.role !== "MethodCall" && view.role !== "SourceCall" && view.role !== "ExternalCall" && view.role !== "ValueCall" && view.role !== "TypeTest" && view.role !== "ExplicitCopy" && view.role !== "Convert"
            && view.role !== "Construct" && view.role !== "FixedArrayZero" && view.role !== "FixedArrayElements"
            && view.role !== "ResourceBuild" && view.role !== "ResourceCall" && view.role !== "FinFrom") throw new Error("Not an invocation");
        return view.data.bindings.syntax().argumentCount(view.node);
    }

    captureCount(): uint32 {
        const view = readRecord(this, this.slot, "CheckedUse");
        const plan: borrow<CapturePlan | null> = selectedClosure(view.data.bodies, view.node).captures;
        return plan === null ? 0 : plan.count();
    }

    captureRoot(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, captureAt(view.data.bodies, view.node, position).root.index());
    }

    captureSite(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        return issueCredential(view.data.refs.node, captureAt(view.data.bodies, view.node, position).site.index());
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
        return issueCredential(view.data.refs.node, use.occurrence.index());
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actSourceCall) && !action.kind.same(actExternalCall) && !action.kind.same(actMethodCall)
                && !action.kind.same(actValueCall) && !action.kind.same(actOperatorCall)
                && !action.kind.same(actOperatorUpdate))) throw new Error("Not a result call");
        return view.data.bodies.ops.resultCopyOf(action);
    }

    fieldInstallation(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actFieldPlace)) throw new Error("Not a field destination");
        return resultAccess(view.data.bodies.ops.field.get(action).installation);
    }

    fieldAccess(): ResultAccess {
        const view = readRecord(this, this.slot, "CheckedUse");
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || (!action.kind.same(actFieldName) && !action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy)
                && !action.kind.same(actFieldPlace) && !action.kind.same(actConditionalFieldWrite)
                && !action.kind.same(actInitializeField) && !action.kind.same(actReplaceField))) throw new Error("Not a field selection");
        const field = view.data.bindings.definition(view.data.bodies.ops.fieldOf(action));
        return resultAccess(view.data.headers.loanAccess(view.data.bindings, view.data.bindings.syntax().fieldType(field)));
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
        return issueCredential(view.data.refs.node, view.data.bindings.syntax().argument(view.node, slot).index());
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
        const actual = view.data.bindings.syntax().argument(view.node, slot);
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
        return issueCredential(view.data.refs.node, suspension(view.data.bodies, view.node).at(position).source.index());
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const role = requireRelease(view.data, view.owner, view.node).role;
        if (role.binding()) return "Binding";
        if (role.temporary()) return "Temporary";
        if (role.installation()) return "Installation";
        if (role.overwrite()) return "Overwrite";
        throw new Error("Unknown cleanup role");
    }

    releaseStorage(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const slot = requireRelease(view.data, view.owner, view.node);
        return issueCredential(view.data.refs.type, slot.storage.index());
    }

    releaseRegion(): NodeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        const slot = requireRelease(view.data, view.owner, view.node);
        return issueCredential(view.data.refs.node, slot.region.index());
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
        const view = readRecord(this, this.slot, "CheckedUse");
        const method = view.data.bodies.actionAt(view.node);
        if (method !== null && (method.kind.same(actOperatorCall) || method.kind.same(actOperatorUpdate))) {
            const entry = view.data.bodies.selectedEntry(view.node, view.owner, view.data.bodies.ops.slot.get(method).declaration);
            if (entry === null) throw new Error("Missing operator entry");
            return issueCredential(view.data.refs.entry, entry.index());
        }
        if (method !== null && (method.kind.same(actMethodCall) || method.kind.same(actMethodTarget) || method.kind.same(actMethodName))) {
            const target = method.kind.same(actMethodCall) ? view.data.bodies.ops.methodCall.get(method).target : view.data.bodies.ops.method.get(method);
            const entry = view.data.bodies.selectedEntry(view.node, view.owner, target.declaration);
            if (entry === null) throw new Error("No concrete method entry");
            return issueCredential(view.data.refs.entry, entry.index());
        }
        if (view.role === "Construct") {
            const action = view.data.bodies.actionAt(view.node);
            if (action === null || !action.kind.same(actConstruct)) throw new Error("No construction");
            const initializer = view.data.bodies.ops.construction.get(action).initializer;
            if (initializer === null) throw new Error("No source initializer");
            const entry = view.data.bodies.selectedEntry(view.node, view.owner, initializer.declaration);
            if (entry === null) throw new Error("No concrete initializer entry");
            return issueCredential(view.data.refs.entry, entry.index());
        }
        if (view.role === "FunctionValue" || view.role === "FunctionTarget" || view.role === "SourceCall") {
            const entry = view.data.bodies.selectedEntry(view.node, view.owner, functionTarget(view.data.bodies, view.node));
            if (entry === null) throw new Error("Missing function entry");
            return issueCredential(view.data.refs.entry, entry.index());
        }
        if ((view.role !== "Function" && view.role !== "Constructor"
            && view.role !== "Method" && view.role !== "StaticMethod") || view.owner.entry === null) throw new Error("Not an executable function");
        return issueCredential(view.data.refs.entry, view.owner.entry.index());
    }

    parameterPosition(): uint32 | null {
        const view = readRecord(this, this.slot, "CheckedUse");
        return view.data.bodies.parameterAt(view.node);
    }

    type(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if (view.role === "Interface") {
            const template = view.data.headers.declaredType(view.data.bindings.syntax(), view.owner.declaration);
            return projectedType(view.data, view.owner, template);
        }
        if (view.role === "Requirement" || view.role === "ExternalFunction" || view.role === "Function" || view.role === "FunctionTemplate"
            || view.role === "Constructor" || view.role === "ConstructorTemplate"
            || view.role === "Method" || view.role === "MethodTemplate"
            || view.role === "StaticMethod" || view.role === "StaticMethodTemplate") throw new Error("Use callableType for functions");
        const type = view.data.bodies.actionTypeAt(view.node) ?? view.data.headers.typeAt(view.node);
        if (type === null) throw new Error("Expected a typed use");
        return projectedType(view.data, view.owner, type);
    }

    scope(): ScopeRef {
        const view = readRecord(this, this.slot, "CheckedUse");
        if ((view.role !== "Block" && !view.data.bindings.syntax().kind(view.node).same(formFor)) || view.owner.inventory === null) {
            throw new Error("Not a lexical scope");
        }
        return issueCredential(view.data.refs.scope, view.data.bindings.scopeOf(view.node).index());
    }
}
