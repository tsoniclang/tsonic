import { is, Error, type borrow, type uint32 } from "../platform/core.js";
import { type BinderValue, type LocalValue, type ConstantValue, type ParameterValue } from "../names/symbol.js";
import { legacyArgument, legacyArrowBody, legacyArrowResult, legacyIsTemplate, legacyKind, legacyLocalType,
    legacyLoopTest, legacyParameter, legacyParameterCount, legacyStaticLiteral, legacyUngroup, formArrow,
    formAssign, formBlock, formCall, formCatch, formCatchParameter, formCoalesce, formConditional, formConst,
    formConstruct, formFinally, formFloatLiteral, formFor, formIf, formIntegerLiteral, formLet,
    formLogicalAnd, formLogicalOr, formMember, formNegativeArgument, formThrow, formTry, formTypeArguments,
    formUnaryMinus, formUnaryPlus, formUninitializedLet, formUsing, formValueName, formWhile } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { kindBoolean, kindCallable, kindError, kindGuard, kindInterface, kindNever, kindStaticValue, kindUnion,
    kindVoid } from "../types/domains.js";
import { actAcknowledgement, actAndThen, actArrowParameter, actArrowParameterName, actBindLocal, actBranch, actCatch,
    actCatchParameter, actClosure, actCoalesce, actConditional, actConditionalParameterWrite, actConstantRead,
    actDeclareLocal, actExplicitMove, actExternalCall, actFieldCopy, actFieldPlace, actFieldRead, actFinally,
    actIndexCopy, actIndexPlace, actIndexRead, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalName,
    actLocalPlace, actLocalRead, actMoveClosure, actMoveTarget, actNumeric, actOperatorUpdate, actOrElse,
    actParameterCopy, actParameterPlace, actParameterRead, actPayloadCopy, actPayloadPlace, actPayloadRead,
    actReplaceParameter, actResourceCall, actStaticArgument, actStaticRead, actThrow, actTry, actTypeName, actUnsafe,
    actUnsafeTarget } from "../check/action-kinds.js";
import { headerBlock, headerMagnitude, headerTypeArguments } from "../check/header-uses.js";
import { type NodeList } from "../syntax/node.js";
import { inlineOperand } from "../check/external.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies } from "../check/body-data.js";
import type { CapturePlan } from "../check/environment.js";
import { resourceLock } from "../check/storage-actions.js";
import { type ContextId, type ContextDomain } from "../base/ids.js";
import { sameTypeId, type TypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkAnnotation } from "./declarations.js";
import { checkExits } from "./exits.js";
import { captures, sameCore, sameCallee, checkMovedOwner } from "./operation-targets.js";
import { checkMember, checkInvocation, checkDestination, checkConstruction } from "./member-operations.js";
import { checkSuspension, checkCall, checkIntrinsic } from "./call-operations.js";

function checkEnvironment(syntax: Syntax, bindings: Bindings, bodies: Bodies, arrow: NodeId): void {
    const closure = bodies.actionAt(arrow);
    if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing closure");
    const uses = bindings.captureCount(arrow);
    const plan: borrow<CapturePlan | null> = bodies.ops.closure.get(closure).captures;
    if (plan === null) {
        if (uses !== 0) throw new Error("Missing environment");
        return;
    }
    let next: uint32 = 0;
    let writes = false;
    for (let index: uint32 = 0; index < uses; index += 1) {
        const use = bindings.capture(arrow, index);
        const slot = plan.position(use.occurrence);
        if (slot === null || slot > next || !captures(bodies, arrow, use.occurrence, use.root)
            || (use.through !== null && !captures(bodies, use.through, use.occurrence, use.root))) {
            throw new Error("Crossed closure use");
        }
        if (slot !== next) continue;
        next += 1;
        const capture = plan.at(slot);
        if (capture.site.position <= arrow.position || capture.site.position >= syntax.subtreeEnd(arrow)) {
            throw new Error("Crossed capture site");
        }
        let root = capture.site;
        for (let depth: uint32 = 0; depth < capture.depth; depth += 1) {
            const action = bodies.actionAt(root);
            if (action === null || (!action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy) && !action.kind.same(actFieldPlace)
                    && !action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy)
                    && !action.kind.same(actPayloadPlace) && !action.kind.same(actIndexRead)
                    && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace))) {
                throw new Error("Invalid capture projection");
            }
            root = legacyUngroup(syntax, syntax.child(root, 0));
        }
        const position = plan.position(root);
        if (position === null || position !== slot) throw new Error("Crossed capture root");
        writes = writes || capture.writes;
    }
    if (next !== plan.count() || writes !== plan.writes) throw new Error("Invalid environment");
}

function checkArrow(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    context: ContextId, site: NodeId, signature: TypeId): void {
    const types = headers.types();
    if (!types.kind(signature).same(kindCallable) || types.parameterCount(signature) !== legacyParameterCount(syntax, site)) {
        throw new Error("Missing arrow signature");
    }
    for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, site); slot += 1) {
        const parameter = legacyParameter(syntax, site, slot);
        const name = syntax.child(parameter, 0);
        const binding = bodies.actionIn(parameter, context);
        const named = bodies.actionIn(name, context);
        const type = types.parameterType(signature, slot);
        const access = types.parameterAccess(signature, slot);
        if (binding === null || !binding.kind.same(actArrowParameter) || named === null || !named.kind.same(actArrowParameterName)
            || bodies.ops.arrow.get(binding).local.position !== parameter.position || bodies.ops.arrow.get(named).local.position !== parameter.position
            || bodies.ops.arrow.get(binding).parameter !== slot || bodies.ops.arrow.get(named).parameter !== slot || !bodies.ops.arrow.get(binding).access.same(access) || !bodies.ops.arrow.get(named).access.same(access)
            || binding.type.position !== type.position || named.type.position !== type.position) {
            throw new Error("Crossed arrow input");
        }
        const annotation = legacyLocalType(syntax, parameter);
        if (annotation !== null) {
            if (!headers.parameterAccess(syntax, parameter).same(access)) throw new Error("Wrong arrow access");
            checkAnnotation(bindings, headers, bodies, annotation, syntax.subtreeEnd(annotation), context, slot, type);
        }
    }
    const result = legacyArrowResult(syntax, site);
    if (result !== null) checkAnnotation(bindings, headers, bodies, result, syntax.subtreeEnd(result), context, null, types.resultType(signature));
}

export function checkOperations(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, start: uint32, end: uint32): uint32 {
    const parent = bindings.parent(declaration);
    const template = legacyIsTemplate(syntax, declaration.position);
    const unit = bodies.context(context);
    const body = unit.body;
    const inventory = unit.inventory;
    let arrows: NodeList | null = null;
    let moving: NodeId | null = null;
    let nested: uint32 = 0;
    let ordinal: uint32 = body === null ? 0 : 1;
    for (let index = start; index < end; index += 1) {
        const site = new Id<Node>(index);
        while (arrows !== null && arrows.count() !== 0 && syntax.subtreeEnd(arrows.at(arrows.count() - 1)) <= index) arrows.pop();
        const arrow = arrows === null || arrows.count() === 0 ? null : arrows.at(arrows.count() - 1);
        if (legacyKind(syntax, site).same(formBlock) || legacyKind(syntax, site).same(formFor)) {
            if (inventory === null || bindings.scopeOf(site).position !== bodies.scopes(inventory).first().position + ordinal) {
                throw new Error("Wrong lexical scope");
            }
            ordinal += 1;
        }
        if (legacyKind(syntax, site).same(formBlock)) {
            if (!bodies.hasHeader(site, context, headerBlock)) throw new Error("Missing nested block");
            continue;
        }
        if (legacyKind(syntax, site).same(formTypeArguments)) {
            if (!bodies.hasHeader(site, context, headerTypeArguments)) throw new Error("Missing call type arguments");
            const last = syntax.subtreeEnd(site);
            for (let slot: uint32 = 0; slot < syntax.childCount(site); slot += 1) {
                const root = syntax.child(site, slot);
                const source = bindings.inputSource(root);
                const argument = bodies.actionIn(root, context);
                if (source !== null && argument !== null && argument.kind.same(actStaticArgument)) {
                    const origin = is<ConstantValue>(source) ? bindings.definition(source.owner)
                        : is<LocalValue>(source) && legacyKind(syntax, source.site).same(formConst) ? source.site : null;
                    const domain = headers.types().staticDomain(argument.type);
                    if (origin === null || domain === null || !sameTypeId(domain, bodies.actionTypeAt(origin))) {
                        throw new Error("Wrong static input");
                    }
                    continue;
                }
                if (legacyStaticLiteral(syntax, root)) {
                    if (argument === null || !argument.kind.same(actStaticArgument) || !headers.types().kind(argument.type).same(kindStaticValue)
                        || (legacyKind(syntax, root).same(formNegativeArgument) && !bodies.hasHeader(syntax.child(root, 0), context, headerMagnitude))) {
                        throw new Error("Missing static argument");
                    }
                    continue;
                }
                const type = headers.typeAt(root);
                if (type === null) throw new Error("Missing call annotation");
                if (source !== null && (argument === null || !argument.kind.same(actTypeName) || argument.type.position !== type.position)) {
                    throw new Error("Wrong explicit type input");
                }
                checkAnnotation(bindings, headers, bodies, root, syntax.subtreeEnd(root), context, null, type);
            }
            index = last - 1;
            continue;
        }
        const operation = bodies.actionIn(site, context);
        if (operation === null) throw new Error("Missing body action");
        const supply = bodies.interfaces().supply(site);
        if (supply !== null) {
            const types = headers.types();
            const claim = headers.contracts.atHead(supply.head);
            const sourceType = operation.kind.same(actOperatorUpdate) ? types.resultType(bodies.ops.slot.get(operation).signature) : operation.type;
            if (!types.kind(supply.destination).same(kindInterface) || supply.access.mutable()
                || claim.environment.owner.position !== types.nominalOwner(supply.destination).position
                || (supply.source.position !== sourceType.position && !types.kind(sourceType).same(kindUnion))) {
                throw new Error("Invalid interface delivery");
            }
            const width = bodies.width(context);
            for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
                const specialization = bodies.context(new Id<ContextDomain>(context.position + slot)).specialization;
                const id = bodies.interfaces().witness(specialization, site);
                const source = bodies.projectType(types, specialization, supply.source);
                const destination = bodies.projectType(types, specialization, supply.destination);
                if (source.position === destination.position) {
                    if (id !== null) throw new Error("Unexpected identity witness");
                    continue;
                }
                if (id === null) throw new Error("Missing delivery witness");
                const witness = bodies.interfaces().table(id);
                if (witness.source.position !== source.position || witness.destination.position !== destination.position) {
                    throw new Error("Unclosed delivery");
                }
            }
        }
        const form = legacyKind(syntax, site);
        if (operation.kind.same(actAcknowledgement)) {
            if (!form.same(formArrow) || legacyParameterCount(syntax, site) !== 0 || legacyArrowResult(syntax, site) !== null
                || !sameTypeId(bodies.actionTypeAt(legacyArrowBody(syntax, site)), operation.type)) throw new Error("Invalid acknowledgement");
            continue;
        }
        if (operation.kind.same(actUnsafeTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.unsafe.get(operation).operation)) {
            throw new Error("Crossed unsafe target");
        }
        if (operation.kind.same(actUnsafe)) {
            const input = inlineOperand(syntax, site);
            const target = bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0)));
            const selected = input === null ? null : bodies.actionAt(legacyUngroup(syntax, input));
            if (target === null || !target.kind.same(actUnsafeTarget) || !bodies.ops.unsafe.get(target).operation.same(bodies.ops.unsafe.get(operation).operation)) {
                throw new Error("Invalid unsafe operation");
            }
            const acknowledgement = bodies.actionAt(legacyUngroup(syntax, legacyArgument(syntax, site, 0)));
            const token = selected !== null && selected.kind.same(actExternalCall)
                ? bodies.ops.externalCall.get(selected).acknowledgement : null;
            if (acknowledgement === null || !acknowledgement.kind.same(actAcknowledgement)
                || selected === null || !selected.kind.same(actExternalCall) || selected.type.position !== operation.type.position
                || token === null || token.position !== site.position) throw new Error("Invalid unsafe operation");
        }
        if (form.same(formArrow) || operation.kind.same(actClosure)) {
            if (!form.same(formArrow) || !operation.kind.same(actClosure)) throw new Error("Missing arrow action");
            if (bodies.ops.closure.get(operation).moving !== (moving !== null && moving.position === site.position)) throw new Error("Wrong arrow movement");
            moving = null;
            checkArrow(syntax, bindings, headers, bodies, context, site, operation.type);
            checkEnvironment(syntax, bindings, bodies, site);
            const root = legacyArrowBody(syntax, site);
            if (legacyKind(syntax, root).same(formBlock)) {
                if (inventory === null) throw new Error("Missing arrow scope");
                const scopes = bodies.scopes(inventory);
                const scope = bindings.scopeOf(root);
                const exits = scopes.exits(scope);
                if (exits.block.position !== root.position) throw new Error("Missing arrow exits");
                nested += checkExits(syntax, bindings, bodies, scopes, scope);
            }
            if (arrows === null) arrows = new IdList<Node>();
            arrows.append(site);
            index = root.position - 1;
            continue;
        }
        if ((form.same(formIntegerLiteral) || form.same(formFloatLiteral)) !== (operation.kind.same(actNumeric))) {
            throw new Error("Numeric payload outside its source literal");
        }
        if (form.same(formIf) || form.same(formFor) || form.same(formWhile)) {
            const condition = form.same(formIf) ? syntax.child(site, 0) : legacyLoopTest(syntax, site);
            const test = condition === null ? null : bodies.actionAt(condition);
            const type = test === null ? null : headers.types().kind(test.type);
            if (!operation.kind.same(actBranch)) throw new Error("Missing branch");
            if (condition === null) {
                if (!bodies.ops.branch.get(operation).outcome.first || bodies.ops.branch.get(operation).outcome.second) throw new Error("Conditional exit without a test");
            } else if (type === null || (type.same(kindNever) ? !bodies.ops.branch.get(operation).outcome.neither() : !type.same(kindBoolean))) {
                throw new Error("Invalid discriminator");
            }
        }
        if ((form.same(formConditional) && !operation.kind.same(actConditional)) || (form.same(formCoalesce) && !operation.kind.same(actCoalesce))
            || (form.same(formLogicalAnd) && !operation.kind.same(actAndThen)) || (form.same(formLogicalOr) && !operation.kind.same(actOrElse))) {
            throw new Error("Crossed expression choice");
        }
        if (form.same(formTry) || form.same(formCatch) || form.same(formFinally)) {
            const region = form.same(formTry) ? actTry : form.same(formCatch) ? actCatch : actFinally;
            if (!operation.kind.same(region) || !headers.types().kind(operation.type).same(kindVoid)) throw new Error("Crossed exception region");
            continue;
        }
        if (form.same(formThrow)) {
            const child = bodies.actionAt(syntax.child(site, 0));
            const kind = child === null ? null : headers.types().kind(child.type);
            if (!operation.kind.same(actThrow) || !headers.types().kind(operation.type).same(kindNever)
                || kind === null || (!kind.same(kindError) && !kind.same(kindNever))) throw new Error("Invalid throw operand");
            continue;
        }
        if (form.same(formCatchParameter)) {
            const name = bodies.actionAt(syntax.child(site, 0));
            if (!operation.kind.same(actCatchParameter) || name === null || !name.kind.same(actLocalName) || bodies.ops.local.get(name).local.position !== index
                || name.type.position !== operation.type.position || bodies.ops.local.get(operation).local.position !== index
                || !bodies.ops.local.get(operation).access.value() || !bodies.ops.local.get(name).access.value() || !headers.types().kind(operation.type).same(kindError)) {
                throw new Error("Crossed caught error");
            }
            continue;
        }
        if (form.same(formLet) || form.same(formConst) || form.same(formUsing) || form.same(formUninitializedLet)) {
            const name = syntax.child(site, 0);
            const binding = bodies.actionAt(name);
            if (!operation.kind.same(form.same(formUninitializedLet) ? actDeclareLocal : actBindLocal)
                || bodies.ops.local.get(operation).local.position !== index || binding === null || !binding.kind.same(actLocalName) || bodies.ops.local.get(binding).local.position !== index
                || !bodies.ops.local.get(binding).access.same(bodies.ops.local.get(operation).access) || (form.same(formUninitializedLet) && !bodies.ops.local.get(operation).access.value())
                || binding.type.position !== operation.type.position || headers.types().kind(operation.type).same(kindVoid)) {
                throw new Error("Missing local declaration");
            }
            if (form.same(formUsing)) {
                const lock = bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 1)));
                if (lock === null || !lock.kind.same(actResourceCall) || !bodies.ops.resourceCall.get(lock).target.operation.same(resourceLock)
                    || !headers.types().kind(operation.type).same(kindGuard)) throw new Error("Invalid guard source");
            }
            const annotation = legacyLocalType(syntax, site);
            if (annotation !== null) {
                const after = syntax.subtreeEnd(annotation);
                checkAnnotation(bindings, headers, bodies, annotation, after, context, null, operation.type);
                index = after - 1;
            }
            continue;
        }
        if (operation.kind.same(actStaticRead)) {
            const value = bindings.expressionValue(declaration, site);
            const binder = is<BinderValue>(value) ? value.site : null;
            if (binder === null || !sameTypeId(headers.typeAt(binder), bodies.ops.staticRead.get(operation).variable)
                || !sameTypeId(headers.types().staticDomain(bodies.ops.staticRead.get(operation).variable), operation.type)) {
                throw new Error("Crossed static parameter");
            }
        }
        if (operation.kind.same(actConstantRead)) {
            const binding = bindings.expressionValue(declaration, site);
            const constant = is<ConstantValue>(binding) ? binding.owner : null;
            if (!form.same(formValueName) || constant === null || constant.position !== bodies.ops.constantRead.get(operation).declaration.position
                || bindings.definition(constant).position !== bodies.ops.constantRead.get(operation).definition.position
                || headers.declaredType(syntax, constant).position !== operation.type.position) {
                throw new Error("Crossed constant reference");
            }
        }
        if (operation.kind.same(actLocalRead) || operation.kind.same(actLocalCopy) || operation.kind.same(actLocalPlace)) {
            const binding = bindings.expressionValue(declaration, site);
            const local = bodies.actionAt(bodies.ops.local.get(operation).local);
            const origin = is<LocalValue>(binding) ? binding.site : null;
            if (!form.same(formValueName) || origin === null
                || origin.position !== bodies.ops.local.get(operation).local.position || bodies.ops.local.get(operation).local.position >= index
                || (local === null || local.type.position !== bodies.ops.local.get(operation).storage.position)
                || (arrow !== null && bodies.ops.local.get(operation).local.position < arrow.position && !captures(bodies, arrow, site, bodies.ops.local.get(operation).local))
                || (operation.kind.same(actLocalPlace) && bodies.ops.local.get(operation).access.read())
                || (operation.kind.same(actLocalPlace) && local.kind.same(actArrowParameter) && bodies.ops.arrow.get(local).access.read())
                || (operation.kind.same(actLocalPlace) && legacyKind(syntax, bodies.ops.local.get(operation).local).same(formConst))) {
                throw new Error("Crossed local use");
            }
        }
        if (form.same(formMember)) checkMember(syntax, bindings, headers, bodies, site, operation);
        checkInvocation(syntax, bindings, headers, bodies, context, site, operation, form, template);
        checkDestination(syntax, bindings, headers, bodies, declaration, site, operation, form, parent, arrow, body);
        if (form.same(formConstruct)) {
            index = checkConstruction(syntax, bindings, headers, bodies, declaration, context, site, operation, parent) - 1;
            continue;
        }
        if (operation.kind.same(actLiteralSign)) {
            if (!form.same(formUnaryPlus) && !form.same(formUnaryMinus)) throw new Error("Missing source sign");
            const operand = legacyUngroup(syntax, syntax.child(site, 0));
            const literal = bodies.actionAt(operand);
            if (literal === null || !literal.kind.same(actNumeric) || operation.type.position !== literal.type.position) {
                throw new Error("Sign without its selected literal");
            }
        }
        checkSuspension(syntax, bindings, headers, bodies, declaration, context, site, operation, form, arrow, body);
        checkCall(syntax, bindings, headers, bodies, declaration, site, operation);
        if (operation.kind.same(actMoveTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.moveTarget.get(operation).operation)) {
            throw new Error("Crossed move intrinsic");
        }
        if (operation.kind.same(actExplicitMove) || operation.kind.same(actMoveClosure)) {
            if (!form.same(formCall) || syntax.childCount(site) !== 2
                || !sameCallee(bodies.ops, bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0))), operation)) {
                throw new Error("Wrong move target");
            }
            const leaf = legacyUngroup(syntax, legacyArgument(syntax, site, 0));
            if (operation.kind.same(actMoveClosure)) {
                const selection = bodies.actionAt(leaf);
                if (selection === null || selection.type.position !== operation.type.position) throw new Error("Wrong move operand");
                if (!selection.kind.same(actClosure) || !bodies.ops.closure.get(selection).moving || !legacyKind(syntax, leaf).same(formArrow)) {
                    throw new Error("Missing moving literal");
                }
                moving = leaf;
                continue;
            }
            checkMovedOwner(syntax, bindings, headers, bodies, declaration, body, leaf, operation.type);
        }
        checkIntrinsic(syntax, bindings, headers, bodies, declaration, context, site, operation, form, template);
        if ((operation.kind.same(actReplaceParameter) || operation.kind.same(actInitializeParameter) || operation.kind.same(actConditionalParameterWrite))
            && !form.same(formAssign)) throw new Error("Crossed parameter replacement");
        if (operation.kind.same(actParameterRead) || operation.kind.same(actParameterCopy) || operation.kind.same(actParameterPlace)) {
            if (body === null || (arrow !== null && !captures(bodies, arrow, site, legacyParameter(syntax, bindings.definition(declaration), bodies.ops.parameter.get(operation).parameter)))) {
                throw new Error("Unexpected declaration parameter");
            }
            if (operation.kind.same(actParameterPlace)
                && headers.types().parameterAccess(body.callableType(), bodies.ops.parameter.get(operation).parameter).read()) {
                throw new Error("Read parameter used as writable storage");
            }
            const expected = headers.types().parameterType(body.callableType(), bodies.ops.parameter.get(operation).parameter);
            const target = bindings.expressionValue(declaration, site);
            const position = is<ParameterValue>(target) ? target.slot : null;
            if (position === null || position !== bodies.ops.parameter.get(operation).parameter
                || expected.position !== bodies.ops.parameter.get(operation).storage.position) throw new Error("Crossed parameter access");
        }
    }
    return nested;
}
