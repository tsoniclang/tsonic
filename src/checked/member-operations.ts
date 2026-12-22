import { is, Error, type uint32 } from "../platform/core.js";
import { type ClassValue, typeSource } from "../names/symbol.js";
import { Kind, libraryKind, kindFin, kindFixedArray, kindGuard, kindInterface, kindNever, kindNominal,
    kindShared, kindUInt32, kindVariable, kindVoid } from "../types/domains.js";
import { libraryFixedArray } from "../names/standard.js";
import { legacyArgumentCount, legacyKind, legacyReadonlyField, legacyRestricted, legacyUngroup,
    type SyntaxForm, formAssign, formIndex, formRequirement, formThis, numericOperator } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { actArrayName, actArrayTarget, actClassQualifier, actCompound, actConditionalFieldWrite,
    actConditionalLocalWrite, actConditionalParameterWrite, actConstruct, actConstructorName, actConstructorTarget,
    actFieldName, actFieldPlace, actFinFactory, actFinFactoryName, actFinQualifier, actFixedArrayElements,
    actFixedArrayZero, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField, actInitializeLocal,
    actInitializeParameter, actLocalPlace, actLocalRead, actMethodCall, actMethodName, actMethodTarget,
    actOperationName, actOperatorCall, actOperatorUpdate, actParameterPlace, actPayloadCopy, actPayloadName,
    actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy, actReplaceField, actReplaceIndex, actReplaceLocal,
    actReplaceParameter, actReplacePayload, actResourceBuild, actResourceConstructor, actResourceName,
    actResourceTarget, actSourceCall } from "../check/action-kinds.js";
import type { Bindings } from "../names/scopes.js";
import { updateOperator } from "../check/arithmetic.js";
import type { Bodies, CheckedBody } from "../check/body-data.js";
import type { Action } from "../check/action-columns.js";
import { type ContextId, type ContextDomain } from "../base/ids.js";
import { sameTypeId } from "../types/type-rows.js";
import { type DeclarationId, sameDeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkAnnotation } from "./declarations.js";
import { captures, sameMethod, selectedArguments, checkSourceEndpoint } from "./operation-targets.js";

export function checkMember(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies, site: NodeId,
    operation: Action): void {
    const base = bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0)));
    const selector = syntax.child(site, 1);
    const member = bodies.actionAt(selector);
    if (operation.kind.same(actResourceTarget)) {
        if (base === null || bodies.ops.resourceTarget.get(operation).base.position !== syntax.child(site, 0).position
            || member === null || !member.kind.same(actOperationName) || member.type.position !== operation.type.position) throw new Error("Crossed resource operation");
    } else if (operation.kind.same(actPayloadRead) || operation.kind.same(actPayloadCopy) || operation.kind.same(actPayloadPlace)) {
        const types = headers.types();
        const payload = bodies.ops.payload.get(operation);
        if (base === null || member === null || !member.kind.same(actPayloadName) || member.type.position !== payload.storage.position
            || !types.kind(base.type).same(payload.guard === null ? kindShared : kindGuard)
            || types.argument(base.type, 0).position !== payload.storage.position
            || (payload.guard === null && operation.kind.same(actPayloadPlace))
            || (payload.guard !== null && (!base.kind.same(actLocalRead) || payload.guard.position !== bodies.ops.local.get(base).local.position))) {
            throw new Error("Crossed protected storage");
        }
    } else if (operation.kind.same(actFinFactory)) {
        if (base === null || !base.kind.same(actFinQualifier) || member === null || !member.kind.same(actFinFactoryName)
            || !bodies.ops.collection.get(base).collection.same(bodies.ops.collection.get(operation).collection) || !bodies.ops.collection.get(member).collection.same(bodies.ops.collection.get(operation).collection)
            || member.type.position !== operation.type.position) throw new Error("Crossed Fin factory selection");
    } else if (operation.kind.same(actMethodTarget)) {
        const method = bodies.ops.method.get(operation);
        const bound = method.bound;
        const contract = bound === null ? null : bindings.sourceType(bound);
        const owner = base !== null && base.kind.same(actClassQualifier) ? bodies.ops.qualifier.get(base).declaration : contract !== null ? typeSource(contract).owner
            : base !== null && (headers.types().kind(base.type).same(kindNominal) || headers.types().kind(base.type).same(kindInterface)) ? headers.types().nominalOwner(base.type) : null;
        if (base === null || member === null || !member.kind.same(actMethodName) || owner === null
            || !sameMethod(bodies.ops.method.get(member), method)
            || (bound !== null && (contract === null || !headers.types().kind(base.type).same(kindVariable)
                || headers.contracts.atHead(bound).receiver.position !== base.type.position
                || (method.actuals === null && !sameTypeId(headers.requirementType(bound, method.declaration), operation.type))))
            || !selectedArguments(syntax, bindings, method.declaration, method.actuals)
            || method.base.position !== syntax.child(site, 0).position
            || (base.kind.same(actClassQualifier)) !== (method.access === null)
            || (method.access !== null && !headers.receiverAccess(syntax, method.declaration).same(method.access))
            || !sameDeclarationId(method.access === null ? bindings.staticMember(owner, selector)
                : bindings.instanceMember(owner, selector), method.declaration)) {
            throw new Error("Crossed method selection");
        }
    } else {
        if (base === null || member === null || !member.kind.same(actFieldName)
            || !bodies.ops.field.accepts(operation.kind)) throw new Error("Missing field selection");
        const field = bodies.ops.field.get(operation);
        if (bodies.ops.fieldWrite.get(member).field.position !== field.field.position
            || member.type.position !== field.storage.position
            || (field.place !== null && field.place.storage.position !== member.type.position)
            || !sameDeclarationId(bindings.instanceMember(headers.types().nominalOwner(base.type), selector), field.field)) {
            throw new Error("Crossed field selection");
        }
    }
}

export function checkInvocation(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    context: ContextId, site: NodeId, operation: Action, form: SyntaxForm, template: boolean): void {
    if (operation.kind.same(actMethodCall) && legacyKind(syntax, bindings.definition(bodies.ops.methodCall.get(operation).target.declaration)).same(formRequirement)) {
        const types = headers.types();
        const method = bodies.ops.methodCall.get(operation).target;
        const base = bodies.actionAt(method.base);
        if (base === null) throw new Error("Missing requirement receiver");
        const width = bodies.width(context);
        for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
            const owner = bodies.context(new Id<ContextDomain>(context.position + slot));
            const receiver = bodies.projectType(types, owner.specialization, base.type);
            const signature = bodies.projectType(types, owner.specialization, method.type);
            const entry = bodies.selectedEntry(site, owner, method.declaration);
            if (types.kind(receiver).same(kindInterface)) {
                if (entry !== null || types.open(receiver) || types.open(signature)
                    || !sameDeclarationId(bindings.parent(method.declaration), types.nominalOwner(receiver))) {
                    throw new Error("Invalid interface endpoint");
                }
            } else if (method.bound === null || entry === null || bodies.entry(entry).callableType().position !== signature.position
                || !sameDeclarationId(bindings.parent(bodies.entry(entry).declaration()), types.nominalOwner(receiver))) {
                throw new Error("Unclosed requirement");
            }
        }
    } else if (operation.kind.same(actSourceCall) || operation.kind.same(actMethodCall)) {
        if (operation.kind.same(actMethodCall)) {
            const target = bodies.ops.methodCall.get(operation).target;
            const receiver = target.access === null ? null : bodies.actionTypeAt(target.base);
            checkSourceEndpoint(syntax, headers, bodies, context, site, target.declaration, target.type, receiver, target.actuals);
        } else {
            const target = bodies.ops.sourceCall.get(operation).target;
            checkSourceEndpoint(syntax, headers, bodies, context, site, target.declaration, target.type, null, target.actuals);
        }
    } else if (operation.kind.same(actOperatorCall) || operation.kind.same(actOperatorUpdate)) {
        checkSourceEndpoint(syntax, headers, bodies, context, site, bodies.ops.slot.get(operation).declaration, bodies.ops.slot.get(operation).signature, null, bodies.ops.slot.get(operation).actuals);
    } else if (operation.kind.same(actConstruct)) {
        const initializer = bodies.ops.construction.get(operation).initializer;
        if (initializer !== null) checkSourceEndpoint(syntax, headers, bodies, context, site, initializer.declaration,
            initializer.signature, operation.type, null);
    }
    if (operation.kind.same(actOperatorCall) || operation.kind.same(actOperatorUpdate)) {
        const group = bindings.operatorMethod(bodies.ops.slot.get(operation).declaration);
        const update = operation.kind.same(actOperatorUpdate);
        const types = headers.types();
        const left = bodies.actionAt(syntax.child(site, 0));
        const right = bodies.actionAt(syntax.child(site, 1));
        const expected = update ? updateOperator(form) : numericOperator(form);
        if (group === null || expected === null || !bodies.ops.slot.get(operation).operator.same(group.slot.operation)
            || !bodies.ops.slot.get(operation).operator.same(expected)
            || !selectedArguments(syntax, bindings, bodies.ops.slot.get(operation).declaration, bodies.ops.slot.get(operation).actuals)
            || (bodies.ops.slot.get(operation).actuals === null && headers.callableType(syntax, bodies.ops.slot.get(operation).declaration).position !== bodies.ops.slot.get(operation).signature.position)
            || types.parameterCount(bodies.ops.slot.get(operation).signature) !== 2 || left === null || right === null
            || !((types.kind(left.type).same(kindNominal) && bindings.hasOperator(types.nominalOwner(left.type), group))
                || (types.kind(right.type).same(kindNominal) && bindings.hasOperator(types.nominalOwner(right.type), group)))
            || (!update && types.resultType(bodies.ops.slot.get(operation).signature).position !== operation.type.position)) {
            throw new Error("Crossed operator selection");
        }
    }
}

export function checkDestination(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, site: NodeId, operation: Action, form: SyntaxForm,
    parent: DeclarationId | null, arrow: NodeId | null, body: CheckedBody | null): void {
    if (form.same(formIndex)) {
        const base = bodies.actionAt(syntax.child(site, 0));
        const index = bodies.actionAt(syntax.child(site, 1));
        const types = headers.types();
        if (base === null || index === null || !types.kind(base.type).same(kindFixedArray)
            || (!operation.kind.same(actIndexPlace) && !operation.kind.same(actIndexCopy) && !operation.kind.same(actIndexRead))
            || bodies.ops.index.get(operation).storage.position !== types.argument(base.type, 0).position) throw new Error("Crossed element storage");
        if (bodies.ops.index.get(operation).bounded) {
            if (!types.kind(index.type).same(kindFin) || types.extent(index.type).position !== types.extent(base.type).position) {
                throw new Error("Crossed bounded index");
            }
        } else if (!types.kind(index.type).same(kindUInt32) && !types.kind(index.type).same(kindNever)) throw new Error("Invalid array index");
    }
    if (operation.kind.same(actCompound) || operation.kind.same(actOperatorUpdate)) {
        const place = bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0)));
        if ((place === null || (!place.kind.same(actPayloadPlace) && !place.kind.same(actIndexPlace) && !place.kind.same(actFieldPlace)
                 && !place.kind.same(actLocalPlace) && !place.kind.same(actParameterPlace)))
            || (operation.kind.same(actCompound) && !headers.types().kind(place.type).same(new Kind(bodies.ops.arithmetic.get(operation).domain)))
            || !headers.types().kind(operation.type).same(kindVoid)) throw new Error("Invalid compound assignment");
    }
    if (form.same(formAssign)) {
        const place = bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0)));
        if (place !== null && place.kind.same(actParameterPlace)) {
            if ((!operation.kind.same(actReplaceParameter) && !operation.kind.same(actInitializeParameter) && !operation.kind.same(actConditionalParameterWrite))
                || bodies.ops.parameter.get(operation).parameter !== bodies.ops.parameter.get(place).parameter || bodies.ops.parameter.get(place).storage.position !== bodies.ops.parameter.get(operation).storage.position
                || !headers.types().kind(operation.type).same(kindVoid) || body === null
                || (!operation.kind.same(actReplaceParameter) && !headers.types().parameterAccess(body.callableType(), bodies.ops.parameter.get(operation).parameter).owned())) {
                throw new Error("Invalid parameter write");
            }
        } else if (place !== null && place.kind.same(actLocalPlace)) {
            if ((!operation.kind.same(actInitializeLocal) && !operation.kind.same(actConditionalLocalWrite) && !operation.kind.same(actReplaceLocal))
                || bodies.ops.local.get(place).local.position !== bodies.ops.local.get(operation).local.position || !headers.types().kind(operation.type).same(kindVoid)) {
                throw new Error("Invalid local write");
            }
        } else if (place !== null && place.kind.same(actPayloadPlace)) {
            if (bodies.ops.payload.get(place).guard === null || !operation.kind.same(actReplacePayload) || !headers.types().kind(operation.type).same(kindVoid)) {
                throw new Error("Invalid protected write");
            }
        } else if (place !== null && place.kind.same(actIndexPlace)) {
            if (!operation.kind.same(actReplaceIndex) || !headers.types().kind(operation.type).same(kindVoid)) throw new Error("Invalid element write");
        } else if (place === null || !place.kind.same(actFieldPlace) || (!operation.kind.same(actInitializeField) && !operation.kind.same(actConditionalFieldWrite) && !operation.kind.same(actReplaceField))
            || bodies.ops.field.get(place).field.position !== bodies.ops.fieldWrite.get(operation).field.position || !headers.types().kind(operation.type).same(kindVoid)
            || (!operation.kind.same(actInitializeField) && legacyReadonlyField(syntax, bindings.definition(bodies.ops.field.get(place).field)))) {
            throw new Error("Invalid field write");
        }
    }
    if (operation.kind.same(actClassQualifier)) {
        const value = bindings.expressionValue(declaration, site);
        const owner = is<ClassValue>(value) ? value.owner : null;
        if (owner === null || owner.position !== bodies.ops.qualifier.get(operation).declaration.position || !headers.types().kind(operation.type).same(kindVoid)) {
            throw new Error("Crossed class qualifier");
        }
    }
    if (form.same(formThis) && ((arrow !== null && !captures(bodies, arrow, site, bindings.definition(declaration)))
        || (!operation.kind.same(actReceiver) && !operation.kind.same(actReceiverCopy)) || parent === null
        || (operation.kind.same(actReceiverCopy) && !headers.types().nominalCapability(operation.type).implicit())
        || operation.type.position !== headers.declaredType(syntax, parent).position)) throw new Error("Invalid receiver");
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, site: NodeId, operation: Action,
    parent: DeclarationId | null): uint32 {
    const target = syntax.child(site, 0);
    const name = syntax.child(target, 0);
    const binding = bindings.expressionValue(declaration, name);
    const types = headers.types();
    const selected = bodies.actionAt(target);
    const identifier = bodies.actionAt(name);
    if (selected === null || selected.type.position !== operation.type.position
        || identifier === null || identifier.type.position !== operation.type.position
        || types.argumentCount(operation.type) !== syntax.childCount(target) - 1) {
        throw new Error("Crossed construction type");
    }
    if (operation.kind.same(actResourceBuild)) {
        const resource = bindings.coreValue(binding);
        if (resource === null || !resource.isResource() || !resource.id.same(bodies.ops.resource.get(operation).resource)
            || !libraryKind(resource).same(bodies.ops.resource.get(operation).resourceKind) || !selected.kind.same(actResourceConstructor) || !identifier.kind.same(actResourceName)
            || !bodies.ops.resource.get(operation).resourceKind.same(types.kind(operation.type)) || types.resultType(bodies.ops.resource.get(operation).signature).position !== operation.type.position
            || legacyArgumentCount(syntax, site) !== 1 || !types.parameterAccess(bodies.ops.resource.get(operation).signature, 0).owned()) {
            throw new Error("Crossed resource constructor");
        }
    } else if (operation.kind.same(actFixedArrayZero) || operation.kind.same(actFixedArrayElements)) {
        const collection = bindings.coreValue(binding);
        if (collection === null || !collection.isCollection() || !collection.denotes(libraryFixedArray)
            || !collection.id.same(bodies.ops.array.get(operation).collection) || !types.kind(operation.type).same(kindFixedArray)
            || !selected.kind.same(actArrayTarget) || !identifier.kind.same(actArrayName)
            || !bodies.ops.collection.get(selected).collection.same(bodies.ops.array.get(operation).collection) || !bodies.ops.collection.get(identifier).collection.same(bodies.ops.array.get(operation).collection)
            || (operation.kind.same(actFixedArrayZero)) !== (legacyArgumentCount(syntax, site) === 0)) {
            throw new Error("Crossed array construction");
        }
    } else {
        const owner = is<ClassValue>(binding) ? binding.owner : null;
        if (!operation.kind.same(actConstruct) || !selected.kind.same(actConstructorTarget) || !identifier.kind.same(actConstructorName)
            || owner === null || types.nominalOwner(operation.type).position !== owner.position) {
            throw new Error("Crossed class construction");
        }
        const initializer = bindings.initializer(owner);
        const actual = bodies.ops.construction.get(operation).initializer;
        if (initializer === null) {
            if (actual !== null || syntax.childCount(site) !== 1) throw new Error("Invalid default construction");
        } else if (actual === null || actual.declaration.position !== initializer.position
            || types.parameterCount(actual.signature) !== syntax.childCount(site) - 1
            || !types.kind(types.resultType(actual.signature)).same(kindVoid)
            || (legacyRestricted(syntax, bindings.definition(initializer)) && (parent === null || parent.position !== owner.position))
            || (types.argumentCount(operation.type) === 0
                && actual.signature.position !== headers.callableType(syntax, initializer).position)) {
            throw new Error("Wrong class initializer");
        }
    }
    for (let slot: uint32 = 0; slot < types.argumentCount(operation.type); slot += 1) {
        const argument = syntax.child(target, slot + 1);
        checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(argument), context, null,
            types.argument(operation.type, slot));
    }
    return syntax.subtreeEnd(target);
}
