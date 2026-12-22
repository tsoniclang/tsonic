import { is, Error, invalidRange, type owned, type uint32 } from "../platform/core.js";
import { type ConstantValue, typeSource } from "../names/symbol.js";
import { legacyArgumentCount } from "../syntax/legacy.js";
import type { ResourceOperation, InvocationEndpoint, CallReceiver } from "../platform/vocabulary.js";
import { actArrayName, actArrayTarget, actCheckOverflow, actClassQualifier, actComptime, actComptimeTarget,
    actConditionalFieldWrite, actConstantRead, actConstruct, actConversionTarget, actConvert, actCopyTarget,
    actExplicitCopy, actExplicitMove, actExternalCall, actFieldCopy, actFieldName, actFieldPlace, actFieldRead,
    actFinFactory, actFinFactoryName, actFinFrom, actFinQualifier, actFixedArrayElements, actFixedArrayZero,
    actInitializeField, actMethodCall, actMethodName, actMethodTarget, actMoveClosure, actMoveTarget, actOperatorCall,
    actOperatorUpdate, actOverflowTarget, actPatternTarget, actReplaceField, actResourceBuild, actResourceCall,
    actResourceTarget, actTypeTest, actUnsafe, actUnsafeTarget, actValueCall } from "../check/action-kinds.js";
import { issueCredential } from "../platform/identity.js";
import { resourceWeaken, resourceUpgrade, resourceLock, resourceLoad, resourceStore } from "../check/storage-actions.js";
import { selectedSignature, sourceDeclaration } from "../check/call-targets.js";
import type { CoreRef, DeclarationRef, EntryRef, NodeRef, TypeRef } from "./references.js";
import { receiverAccess, functionTarget, typeArguments, selectedMethod, projectedType, interfaceReceiver,
    type CheckedUseFields } from "./use-fields.js";

export function selectedCore(view: CheckedUseFields): CoreRef | null {
    if (view.role === "OperatorKey" || view.role === "OperatorBase") {
        const group = view.data.bindings.operatorMethod(view.owner.declaration);
        if (group === null) throw new Error("Missing operator key");
        return issueCredential(view.data.refs.core, group.table.position);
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

export function selectedDeclaration(view: CheckedUseFields): DeclarationRef {
    if (view.role === "StaticArgument") {
        const source = view.data.bindings.inputSource(view.node);
        if (is<ConstantValue>(source)) return issueCredential(view.data.refs.declaration, source.owner.position);
    }
    const decision = view.data.bodies.actionAt(view.node);
    if (decision !== null && (decision.kind.same(actConstantRead) || decision.kind.same(actOperatorCall)
            || decision.kind.same(actOperatorUpdate))) {
        const id = decision.kind.same(actConstantRead) ? view.data.bodies.ops.constantRead.get(decision).declaration
            : view.data.bodies.ops.slot.get(decision).declaration;
        return issueCredential(view.data.refs.declaration, id.position);
    }
    if (decision !== null && (decision.kind.same(actFieldName) || decision.kind.same(actFieldRead) || decision.kind.same(actFieldCopy)
            || decision.kind.same(actFieldPlace) || decision.kind.same(actConditionalFieldWrite)
            || decision.kind.same(actInitializeField) || decision.kind.same(actReplaceField))) {
        return issueCredential(view.data.refs.declaration, view.data.bodies.ops.fieldOf(decision).position);
    }
    if (decision !== null && (decision.kind.same(actMethodCall) || decision.kind.same(actMethodTarget)
            || decision.kind.same(actMethodName))) {
        const selected = decision.kind.same(actMethodCall) ? view.data.bodies.ops.methodCall.get(decision).target : view.data.bodies.ops.method.get(decision);
        return issueCredential(view.data.refs.declaration, selected.declaration.position);
    }
    if (decision !== null && decision.kind.same(actClassQualifier)) return issueCredential(view.data.refs.declaration, view.data.bodies.ops.qualifier.get(decision).declaration.position);
    if (view.role === "Construct" || view.role === "ConstructorTarget" || view.role === "ConstructorName") {
        if (decision === null) throw new Error("Missing construction");
        const owner = view.data.headers.types().nominalOwner(decision.type);
        return issueCredential(view.data.refs.declaration, owner.position);
    }
    if (view.role === "FunctionValue" || view.role === "FunctionTarget" || view.role === "SourceCall"
        || view.role === "ExternalValue" || view.role === "ExternalTarget" || view.role === "ExternalCall") {
        return issueCredential(view.data.refs.declaration, functionTarget(view.data.bodies, view.node).position);
    }
    if (view.role === "TypeName" || view.role === "TypeHead") {
        const type = view.data.bindings.sourceType(view.node);
        if (type === null) throw new Error("Not a source type");
        return issueCredential(view.data.refs.declaration, typeSource(type).owner.position);
    }
    if (view.role !== "ModuleConstant" && view.role !== "ExternalFunction" && view.role !== "Requirement" && view.role !== "Interface"
        && view.role !== "Method" && view.role !== "StaticMethod" && view.role !== "MethodTemplate"
        && view.role !== "StaticMethodTemplate" && view.role !== "Field" && view.role !== "Constructor" && view.role !== "ConstructorTemplate"
        && view.role !== "Class" && view.role !== "Function" && view.role !== "FunctionTemplate" && view.role !== "DefiningName" && view.role !== "TypeAlias"
        && view.role !== "TypeParameters" && view.role !== "TypeParameter" && view.role !== "TypeParameterName") {
        throw new Error("Not a declaration use");
    }
    return issueCredential(view.data.refs.declaration, view.owner.declaration.position);
}

export function selectedEntry(view: CheckedUseFields): EntryRef {
    const method = view.data.bodies.actionAt(view.node);
    if (method !== null && (method.kind.same(actOperatorCall) || method.kind.same(actOperatorUpdate))) {
        const entry = view.data.bodies.selectedEntry(view.node, view.owner, view.data.bodies.ops.slot.get(method).declaration);
        if (entry === null) throw new Error("Missing operator entry");
        return issueCredential(view.data.refs.entry, entry.position);
    }
    if (method !== null && (method.kind.same(actMethodCall) || method.kind.same(actMethodTarget) || method.kind.same(actMethodName))) {
        const target = method.kind.same(actMethodCall) ? view.data.bodies.ops.methodCall.get(method).target : view.data.bodies.ops.method.get(method);
        const entry = view.data.bodies.selectedEntry(view.node, view.owner, target.declaration);
        if (entry === null) throw new Error("No concrete method entry");
        return issueCredential(view.data.refs.entry, entry.position);
    }
    if (view.role === "Construct") {
        const action = view.data.bodies.actionAt(view.node);
        if (action === null || !action.kind.same(actConstruct)) throw new Error("No construction");
        const initializer = view.data.bodies.ops.construction.get(action).initializer;
        if (initializer === null) throw new Error("No source initializer");
        const entry = view.data.bodies.selectedEntry(view.node, view.owner, initializer.declaration);
        if (entry === null) throw new Error("No concrete initializer entry");
        return issueCredential(view.data.refs.entry, entry.position);
    }
    if (view.role === "FunctionValue" || view.role === "FunctionTarget" || view.role === "SourceCall") {
        const entry = view.data.bodies.selectedEntry(view.node, view.owner, functionTarget(view.data.bodies, view.node));
        if (entry === null) throw new Error("Missing function entry");
        return issueCredential(view.data.refs.entry, entry.position);
    }
    if ((view.role !== "Function" && view.role !== "Constructor"
        && view.role !== "Method" && view.role !== "StaticMethod") || view.owner.entry === null) throw new Error("Not an executable function");
    return issueCredential(view.data.refs.entry, view.owner.entry.position);
}

export function selectedEndpoint(view: CheckedUseFields): InvocationEndpoint {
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

export function selectedCallableType(view: CheckedUseFields): TypeRef {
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

export function selectedReceiverAccess(view: CheckedUseFields): CallReceiver {
    if (view.role === "StaticMethod" || view.role === "StaticMethodTemplate") return "Static";
    if (view.role === "Requirement" || view.role === "Method" || view.role === "MethodTemplate") {
        return receiverAccess(view.data.headers.receiverAccess(view.data.bindings.syntax(), view.owner.declaration));
    }
    const method = selectedMethod(view.data.bodies, view.node, "Not a method");
    return method.access === null ? "Static" : receiverAccess(method.access);
}

export function selectedReceiver(view: CheckedUseFields): NodeRef | null {
    const method = selectedMethod(view.data.bodies, view.node, "Not a selected method");
    return method.access === null ? null : issueCredential(view.data.refs.node, method.base.position);
}

export function selectedInitializer(view: CheckedUseFields): DeclarationRef | null {
    const action = view.data.bodies.actionAt(view.node);
    if (action !== null && (action.kind.same(actResourceBuild) || action.kind.same(actFixedArrayZero)
            || action.kind.same(actFixedArrayElements))) return null;
    if (action === null || !action.kind.same(actConstruct)) throw new Error("Not a construction");
    const initializer = view.data.bodies.ops.construction.get(action).initializer;
    return initializer === null ? null : issueCredential(view.data.refs.declaration, initializer.declaration.position);
}

export function selectedResourceOperation(view: CheckedUseFields): ResourceOperation {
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

export function selectedAcknowledgement(view: CheckedUseFields): NodeRef | null {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || !action.kind.same(actExternalCall)) throw new Error("Not an external call");
    const acknowledgement = view.data.bodies.ops.externalCall.get(action).acknowledgement;
    return acknowledgement === null ? null : issueCredential(view.data.refs.node, acknowledgement.position);
}

export function selectedArgumentCount(view: CheckedUseFields): uint32 {
    if (view.role !== "OperatorCall" && view.role !== "OperatorUpdate" && view.role !== "ExplicitMove" && view.role !== "MoveClosure"
        && view.role !== "MethodCall" && view.role !== "SourceCall" && view.role !== "ExternalCall" && view.role !== "ValueCall" && view.role !== "TypeTest" && view.role !== "ExplicitCopy" && view.role !== "Convert"
        && view.role !== "Construct" && view.role !== "FixedArrayZero" && view.role !== "FixedArrayElements"
        && view.role !== "ResourceBuild" && view.role !== "ResourceCall" && view.role !== "FinFrom") throw new Error("Not an invocation");
    return legacyArgumentCount(view.data.bindings.syntax(), view.node);
}

export function selectedInterfaceType(view: CheckedUseFields): TypeRef {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || !action.kind.same(actMethodCall)) throw new Error("Not a method invocation");
    const type = interfaceReceiver(view.data, view.owner, view.data.bodies.ops.methodCall.get(action).target.base);
    if (type === null) throw new Error("Not an interface invocation");
    return issueCredential(view.data.refs.type, type.position);
}

export function selectedCallee(view: CheckedUseFields): NodeRef {
    if (view.role !== "ExplicitMove" && view.role !== "MoveClosure" && view.role !== "MethodCall" && view.role !== "SourceCall" && view.role !== "ExternalCall" && view.role !== "ValueCall" && view.role !== "TypeTest" && view.role !== "ExplicitCopy" && view.role !== "Convert"
        && view.role !== "Construct" && view.role !== "FixedArrayZero" && view.role !== "FixedArrayElements"
        && view.role !== "ResourceBuild" && view.role !== "ResourceCall" && view.role !== "FinFrom") throw new Error("Not an invocation");
    return issueCredential(view.data.refs.node, view.data.bindings.syntax().child(view.node, 0).position);
}

export function selectedTypeArgumentCount(view: CheckedUseFields): uint32 {
    const actuals = typeArguments(view.data.bodies, view.node);
    return actuals === null ? 0 : actuals.count;
}

export function selectedTypeArgument(view: CheckedUseFields, position: owned<uint32>): TypeRef {
    const argumentsList = typeArguments(view.data.bodies, view.node);
    if (argumentsList === null) invalidRange("No type arguments");
    return projectedType(view.data, view.owner, view.data.headers.types().substitutionArgument(argumentsList, position));
}
