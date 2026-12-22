import { kindAbsence, kindBoolean, kindCallable, kindError, kindFin, kindFixedArray, kindGuard, kindInterface,
    kindNever, kindNominal, kindSequence, kindShared, kindStaticValue, kindTask, kindUInt32, kindUnion, kindVariable,
    kindVoid } from "../model/type-kinds.js";
import { actAcknowledgement, actAndThen, actArrayName, actArrayTarget, actArrowParameter, actArrowParameterName,
    actAwait, actBindLocal, actBranch, actCatch, actCatchParameter, actCheckOverflow, actClassQualifier, actClosure,
    actCoalesce, actCompound, actComptime, actComptimeTarget, actConditional, actConditionalFieldWrite,
    actConditionalLocalWrite, actConditionalParameterWrite, actConstantRead, actConstruct, actConstructorName,
    actConstructorTarget, actConversionTarget, actConvert, actCopyTarget, actDeclareLocal, actExplicitCopy,
    actExplicitMove, actExternalCall, actExternalTarget, actExternalValue, actFieldCopy, actFieldName, actFieldPlace,
    actFieldRead, actFinFactory, actFinFactoryName, actFinFrom, actFinQualifier, actFinally, actFixedArrayElements,
    actFixedArrayZero, actFunctionTarget, actFunctionValue, actIndexCopy, actIndexPlace, actIndexRead,
    actInitializeField, actInitializeLocal, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalName,
    actLocalPlace, actLocalRead, actMethodCall, actMethodName, actMethodTarget, actMoveClosure, actMoveTarget,
    actNumeric, actOperationName, actOperatorCall, actOperatorUpdate, actOrElse, actOverflowTarget, actParameterCopy,
    actParameterPlace, actParameterRead, actPatternTarget, actPayloadCopy, actPayloadName, actPayloadPlace,
    actPayloadRead, actReceiver, actReceiverCopy, actReplaceField, actReplaceIndex, actReplaceLocal,
    actReplaceParameter, actReplacePayload, actResourceBuild, actResourceCall, actResourceConstructor,
    actResourceName, actResourceTarget, actReturn, actSourceCall, actStaticArgument, actStaticRead, actThrow, actTry,
    actTypeName, actTypeTest, actUnsafe, actUnsafeTarget, actValueCall, actYield } from "../check/action-kinds.js";
import { formArrow, formAssign, formAwait, formBlock, formCall, formCatch, formCatchParameter, formCoalesce,
    formConditional, formConst, formConstruct, formFinally, formFloatLiteral, formFor, formIf, formIndex,
    formIntegerLiteral, formLet, formLogicalAnd, formLogicalOr, formMember, formMethod, formNegativeArgument,
    formRequirement, formThis, formThrow, formTry, formTypeArguments, formUnaryMinus, formUnaryPlus,
    formUninitializedLet, formUsing, formValueName, formWhile, formYield } from "../syntax/forms.js";
import { headerBlock, headerMagnitude, headerParameter, headerTypeArguments } from "../check/header-uses.js";
import { NodeList } from "../model/id-lists.js";
import { inlineOperand } from "../check/external.js";
import type { Bindings } from "../binding/scopes.js";
import { updateOperator } from "../check/arithmetic.js";
import type { Bodies, CheckedBody } from "../check/contexts.js";
import type { CapturePlan } from "../check/environment.js";
import { resourceLock, selectedTypeArguments, type Action, type Actions, type MethodSelection } from "../check/operations.js";
import { type CoreDeclaration, type CoreId } from "../model/core.js";
import { ContextId, type DeclarationId, NodeId, sameDeclarationId, sameTypeId, type TypeId } from "../model/ids.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import { numericOperator } from "../syntax/events.js";
import type { Syntax } from "../syntax/tree.js";
import type { Environment } from "../types/formation.js";
import { checkAnnotation } from "./declarations.js";
import { checkExits } from "./exits.js";

function captures(bodies: Bodies, arrow: NodeId, occurrence: NodeId, root: NodeId): boolean {
    const closure = bodies.actionAt(arrow);
    if (closure === null || !closure.kind.same(actClosure)) return false;
    const captures: borrow<CapturePlan | null> = bodies.ops.closure.get(closure).captures;
    if (captures === null) return false;
    const slot = captures.position(occurrence);
    return slot !== null && captures.at(slot).root.index() === root.index();
}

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
        if (capture.site.index() <= arrow.index() || capture.site.index() >= syntax.subtreeEnd(arrow)) {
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
            root = syntax.ungroup(syntax.child(root, 0));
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
    if (!types.kind(signature).same(kindCallable) || types.parameterCount(signature) !== syntax.parameterCount(site)) {
        throw new Error("Missing arrow signature");
    }
    for (let slot: uint32 = 0; slot < syntax.parameterCount(site); slot += 1) {
        const parameter = syntax.parameter(site, slot);
        const name = syntax.child(parameter, 0);
        const binding = bodies.actionIn(parameter, context);
        const named = bodies.actionIn(name, context);
        const type = types.parameterType(signature, slot);
        const access = types.parameterAccess(signature, slot);
        if (binding === null || !binding.kind.same(actArrowParameter) || named === null || !named.kind.same(actArrowParameterName)
            || bodies.ops.arrow.get(binding).local.index() !== parameter.index() || bodies.ops.arrow.get(named).local.index() !== parameter.index()
            || bodies.ops.arrow.get(binding).parameter !== slot || bodies.ops.arrow.get(named).parameter !== slot || !bodies.ops.arrow.get(binding).access.same(access) || !bodies.ops.arrow.get(named).access.same(access)
            || binding.type.index() !== type.index() || named.type.index() !== type.index()) {
            throw new Error("Crossed arrow input");
        }
        const annotation = syntax.localType(parameter);
        if (annotation !== null) {
            if (!headers.parameterAccess(syntax, parameter).same(access)) throw new Error("Wrong arrow access");
            checkAnnotation(bindings, headers, bodies, annotation, syntax.subtreeEnd(annotation), context, slot, type);
        }
    }
    const result = syntax.arrowResult(site);
    if (result !== null) checkAnnotation(bindings, headers, bodies, result, syntax.subtreeEnd(result), context, null, types.resultType(signature));
}

function sameCore(actual: CoreDeclaration | null, expected: CoreId): boolean {
    return actual !== null && actual.id.same(expected);
}

function sameArguments(left: Environment | null, right: Environment | null): boolean {
    return left === null ? right === null : right !== null && left.scope === right.scope;
}

function sameMethod(left: MethodSelection, right: MethodSelection): boolean {
    return left.type.index() === right.type.index() && left.declaration.index() === right.declaration.index()
        && left.base.index() === right.base.index()
        && (left.access === null ? right.access === null : right.access !== null && left.access.same(right.access))
        && (left.bound === null ? right.bound === null : right.bound !== null && left.bound.index() === right.bound.index())
        && sameArguments(left.actuals, right.actuals);
}

function sameCallee(ops: Actions, actual: Action | null, call: Action): boolean {
    if (actual === null || actual.type.index() !== ops.targetType(call).index()) return false;
    if (call.kind.same(actMethodCall)) {
        return actual.kind.same(actMethodTarget) && sameMethod(ops.method.get(actual), ops.methodCall.get(call).target);
    }
    if (call.kind.same(actSourceCall) || call.kind.same(actExternalCall)) {
        const target = ops.functionTarget(call);
        if (!actual.kind.same(target.kind)) return false;
        const selected = ops.named.get(actual);
        return selected.declaration.index() === target.declaration.index() && selected.slot === target.slot
            && sameArguments(selected.actuals, target.actuals);
    }
    if (call.kind.same(actResourceCall)) return actual.kind.same(actResourceTarget) && ops.resourceTarget.get(actual).operation.same(ops.resourceCall.get(call).target.operation)
        && ops.resourceTarget.get(actual).base.index() === ops.resourceCall.get(call).target.base.index();
    if (call.kind.same(actTypeTest)) return actual.kind.same(actPatternTarget) && ops.patternTarget.get(actual).operation.same(ops.test.get(call).target.operation)
        && ops.patternTarget.get(actual).pattern.index() === ops.test.get(call).target.pattern.index();
    if (call.kind.same(actExplicitCopy)) return actual.kind.same(actCopyTarget) && ops.copyTarget.get(actual).operation.same(ops.explicitCopy.get(call).target.operation);
    if (call.kind.same(actConvert)) return actual.kind.same(actConversionTarget) && ops.conversionTarget.get(actual).scalar.same(ops.conversion.get(call).target.scalar) && ops.conversionTarget.get(actual).domain.same(ops.conversion.get(call).target.domain)
        && ops.conversionTarget.get(actual).rule.same(ops.conversion.get(call).target.rule);
    if (call.kind.same(actFinFrom)) return actual.kind.same(actFinFactory) && ops.collection.get(actual).collection.same(ops.finFrom.get(call).target.collection);
    if (call.kind.same(actExplicitMove) || call.kind.same(actMoveClosure)) {
        return actual.kind.same(actMoveTarget) && ops.moveTarget.get(actual).operation.same(ops.coreOperation(call));
    }
    if (call.kind.same(actComptime)) return actual.kind.same(actComptimeTarget) && ops.comptimeTarget.get(actual).operation.same(ops.comptime.get(call).target.operation);
    throw new Error("No matched callee");
}

function selectedArguments(syntax: Syntax, bindings: Bindings, declaration: DeclarationId, actuals: Environment | null): boolean {
    const arity = syntax.typeParameterCount(bindings.definition(declaration));
    if (actuals === null) return arity === 0;
    return actuals.owner.index() === declaration.index() && actuals.self === null && actuals.count === arity;
}

function checkSourceEndpoint(syntax: Syntax, headers: Headers, bodies: Bodies, context: ContextId, site: NodeId,
    declaration: DeclarationId, signature: TypeId, receiver: TypeId | null, inputs: Environment | null): void {
    const types = headers.types();
    const generic = syntax.isTemplate(declaration.index());
    const width: uint32 = generic ? bodies.width(context) : 1;
    for (let slot: uint32 = 0; slot < width; slot += 1) {
        const caller = bodies.context(new ContextId(context.index() + slot));
        const selected = bodies.selectedEntry(site, caller, declaration);
        const source = caller.specialization;
        if (generic && source === null && syntax.isTemplate(caller.declaration.index())) {
            if (selected !== null) throw new Error("Executable entry in symbolic call");
            continue;
        }
        if (selected === null) throw new Error("Missing executable entry");
        const entry = bodies.entry(selected);
        const expected = bodies.projectType(types, source, signature);
        if (entry.declaration().index() !== declaration.index() || entry.callableType().index() !== expected.index()) {
            throw new Error("Crossed executable");
        }
        if (!generic) continue;
        const target = bodies.context(bodies.contextOf(selected)).specialization;
        if (target === null) throw new Error("Missing executable specialization");
        const instance = bodies.instance(target);
        const actual = receiver === null ? null : bodies.projectType(types, source, receiver);
        if (!sameTypeId(instance.receiver, actual)) throw new Error("Crossed executable receiver");
        const arity: uint32 = inputs === null ? 0 : inputs.count;
        if (instance.argumentCount() !== arity) throw new Error("Wrong executable arity");
        if (inputs === null) continue;
        for (let index: uint32 = 0; index < inputs.count; index += 1) {
            const term = types.substitutionArgument(inputs, index);
            const argument = bodies.projectType(types, source, term);
            if (argument.index() !== instance.argument(types, index).index()) throw new Error("Crossed executable argument");
        }
    }
}

function checkMovedOwner(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies, declaration: DeclarationId,
    body: CheckedBody | null, leaf: NodeId, type: TypeId): void {
    let node = leaf;
    while (true) {
        const selection = bodies.actionAt(node);
        const projected = node.index() !== leaf.index();
        if (!projected && (selection === null || selection.type.index() !== type.index())) throw new Error("Wrong move operand");
        if (selection === null) throw new Error("Missing move owner");
        if (selection.kind.same(actFieldRead)) {
            if (bodies.ops.field.get(selection).place === null || (projected && selection.type.index() !== bodies.ops.field.get(selection).storage.index())
                || syntax.readonlyField(bindings.definition(bodies.ops.field.get(selection).field))) throw new Error("Invalid field move");
            node = syntax.ungroup(syntax.child(node, 0));
            continue;
        }
        if (selection.kind.same(actReceiver)) {
            if (!syntax.kind(bindings.definition(declaration)).same(formMethod) || !headers.receiverAccess(syntax, declaration).owned()) {
                throw new Error("Borrowed receiver move");
            }
            return;
        }
        if (!selection.kind.same(actLocalRead) && !selection.kind.same(actParameterRead)) throw new Error("Missing move owner");
        if (selection.kind.same(actParameterRead) && (body === null
            || !headers.types().parameterAccess(body.callableType(), bodies.ops.parameter.get(selection).parameter).owned())) {
            throw new Error("Borrowed parameter move");
        }
        if (selection.kind.same(actLocalRead)) {
            const binding = bodies.actionAt(bodies.ops.local.get(selection).local);
            if (binding !== null && binding.kind.same(actArrowParameter) && !bodies.ops.arrow.get(binding).access.owned()) throw new Error("Borrowed arrow input move");
        }
        if (projected && (selection.type.index() !== bodies.ops.storageOf(selection).index()
            || (selection.kind.same(actLocalRead) && syntax.kind(bodies.ops.local.get(selection).local).same(formConst)))) throw new Error("Invalid field owner");
        return;
    }
}

export function checkOperations(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, start: uint32, end: uint32): uint32 {
    const parent = bindings.parent(declaration);
    const template = syntax.isTemplate(declaration.index());
    const unit = bodies.context(context);
    const body = unit.body;
    const inventory = unit.inventory;
    let arrows: NodeList | null = null;
    let moving: NodeId | null = null;
    let nested: uint32 = 0;
    let ordinal: uint32 = body === null ? 0 : 1;
    for (let index = start; index < end; index += 1) {
        const site = new NodeId(index);
        while (arrows !== null && arrows.count() !== 0 && syntax.subtreeEnd(arrows.at(arrows.count() - 1)) <= index) arrows.pop();
        const arrow = arrows === null || arrows.count() === 0 ? null : arrows.at(arrows.count() - 1);
        if (syntax.kind(site).same(formBlock) || syntax.kind(site).same(formFor)) {
            if (inventory === null || bindings.scopeOf(site).index() !== bodies.scopes(inventory).first().index() + ordinal) {
                throw new Error("Wrong lexical scope");
            }
            ordinal += 1;
        }
        if (syntax.kind(site).same(formBlock)) {
            if (!bodies.hasHeader(site, context, headerBlock)) throw new Error("Missing nested block");
            continue;
        }
        if (syntax.kind(site).same(formTypeArguments)) {
            if (!bodies.hasHeader(site, context, headerTypeArguments)) throw new Error("Missing call type arguments");
            const last = syntax.subtreeEnd(site);
            for (let slot: uint32 = 0; slot < syntax.childCount(site); slot += 1) {
                const root = syntax.child(site, slot);
                const source = bindings.inputSource(root);
                const argument = bodies.actionIn(root, context);
                if (source !== null && argument !== null && argument.kind.same(actStaticArgument)) {
                    const origin = source.constant !== null ? bindings.definition(source.constant)
                        : source.local !== null && syntax.kind(source.local).same(formConst) ? source.local : null;
                    const domain = headers.types().staticDomain(argument.type);
                    if (origin === null || domain === null || !sameTypeId(domain, bodies.actionTypeAt(origin))) {
                        throw new Error("Wrong static input");
                    }
                    continue;
                }
                if (syntax.staticLiteral(root)) {
                    if (argument === null || !argument.kind.same(actStaticArgument) || !headers.types().kind(argument.type).same(kindStaticValue)
                        || (syntax.kind(root).same(formNegativeArgument) && !bodies.hasHeader(syntax.child(root, 0), context, headerMagnitude))) {
                        throw new Error("Missing static argument");
                    }
                    continue;
                }
                const type = headers.typeAt(root);
                if (type === null) throw new Error("Missing call annotation");
                if (source !== null && (argument === null || !argument.kind.same(actTypeName) || argument.type.index() !== type.index())) {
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
                || claim.environment.owner.index() !== types.nominalOwner(supply.destination).index()
                || (supply.source.index() !== sourceType.index() && !types.kind(sourceType).same(kindUnion))) {
                throw new Error("Invalid interface delivery");
            }
            const width = bodies.width(context);
            for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
                const specialization = bodies.context(new ContextId(context.index() + slot)).specialization;
                const id = bodies.interfaces().witness(specialization, site);
                const source = bodies.projectType(types, specialization, supply.source);
                const destination = bodies.projectType(types, specialization, supply.destination);
                if (source.index() === destination.index()) {
                    if (id !== null) throw new Error("Unexpected identity witness");
                    continue;
                }
                if (id === null) throw new Error("Missing delivery witness");
                const witness = bodies.interfaces().table(id);
                if (witness.source.index() !== source.index() || witness.destination.index() !== destination.index()) {
                    throw new Error("Unclosed delivery");
                }
            }
        }
        const form = syntax.kind(site);
        if (operation.kind.same(actAcknowledgement)) {
            if (!form.same(formArrow) || syntax.parameterCount(site) !== 0 || syntax.arrowResult(site) !== null
                || !sameTypeId(bodies.actionTypeAt(syntax.arrowBody(site)), operation.type)) throw new Error("Invalid acknowledgement");
            continue;
        }
        if (operation.kind.same(actUnsafeTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.unsafe.get(operation).operation)) {
            throw new Error("Crossed unsafe target");
        }
        if (operation.kind.same(actUnsafe)) {
            const input = inlineOperand(syntax, site);
            const target = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            const selected = input === null ? null : bodies.actionAt(syntax.ungroup(input));
            if (target === null || !target.kind.same(actUnsafeTarget) || !bodies.ops.unsafe.get(target).operation.same(bodies.ops.unsafe.get(operation).operation)) {
                throw new Error("Invalid unsafe operation");
            }
            const acknowledgement = bodies.actionAt(syntax.ungroup(syntax.argument(site, 0)));
            const token = selected !== null && selected.kind.same(actExternalCall)
                ? bodies.ops.externalCall.get(selected).acknowledgement : null;
            if (acknowledgement === null || !acknowledgement.kind.same(actAcknowledgement)
                || selected === null || !selected.kind.same(actExternalCall) || selected.type.index() !== operation.type.index()
                || token === null || token.index() !== site.index()) throw new Error("Invalid unsafe operation");
        }
        if (form.same(formArrow) || operation.kind.same(actClosure)) {
            if (!form.same(formArrow) || !operation.kind.same(actClosure)) throw new Error("Missing arrow action");
            if (bodies.ops.closure.get(operation).moving !== (moving !== null && moving.index() === site.index())) throw new Error("Wrong arrow movement");
            moving = null;
            checkArrow(syntax, bindings, headers, bodies, context, site, operation.type);
            checkEnvironment(syntax, bindings, bodies, site);
            const root = syntax.arrowBody(site);
            if (syntax.kind(root).same(formBlock)) {
                if (inventory === null) throw new Error("Missing arrow scope");
                const scopes = bodies.scopes(inventory);
                const scope = bindings.scopeOf(root);
                const exits = scopes.exits(scope);
                if (exits.block.index() !== root.index()) throw new Error("Missing arrow exits");
                nested += checkExits(syntax, bindings, bodies, scopes, scope);
            }
            if (arrows === null) arrows = new NodeList();
            arrows.append(site);
            index = root.index() - 1;
            continue;
        }
        if ((form.same(formIntegerLiteral) || form.same(formFloatLiteral)) !== (operation.kind.same(actNumeric))) {
            throw new Error("Numeric payload outside its source literal");
        }
        if (form.same(formIf) || form.same(formFor) || form.same(formWhile)) {
            const condition = form.same(formIf) ? syntax.child(site, 0) : syntax.loopTest(site);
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
            if (!operation.kind.same(actCatchParameter) || name === null || !name.kind.same(actLocalName) || bodies.ops.local.get(name).local.index() !== index
                || name.type.index() !== operation.type.index() || bodies.ops.local.get(operation).local.index() !== index
                || !bodies.ops.local.get(operation).access.value() || !bodies.ops.local.get(name).access.value() || !headers.types().kind(operation.type).same(kindError)) {
                throw new Error("Crossed caught error");
            }
            continue;
        }
        if (form.same(formLet) || form.same(formConst) || form.same(formUsing) || form.same(formUninitializedLet)) {
            const name = syntax.child(site, 0);
            const binding = bodies.actionAt(name);
            if (!operation.kind.same(form.same(formUninitializedLet) ? actDeclareLocal : actBindLocal)
                || bodies.ops.local.get(operation).local.index() !== index || binding === null || !binding.kind.same(actLocalName) || bodies.ops.local.get(binding).local.index() !== index
                || !bodies.ops.local.get(binding).access.same(bodies.ops.local.get(operation).access) || (form.same(formUninitializedLet) && !bodies.ops.local.get(operation).access.value())
                || binding.type.index() !== operation.type.index() || headers.types().kind(operation.type).same(kindVoid)) {
                throw new Error("Missing local declaration");
            }
            if (form.same(formUsing)) {
                const lock = bodies.actionAt(syntax.ungroup(syntax.child(site, 1)));
                if (lock === null || !lock.kind.same(actResourceCall) || !bodies.ops.resourceCall.get(lock).target.operation.same(resourceLock)
                    || !headers.types().kind(operation.type).same(kindGuard)) throw new Error("Invalid guard source");
            }
            const annotation = syntax.localType(site);
            if (annotation !== null) {
                const after = syntax.subtreeEnd(annotation);
                checkAnnotation(bindings, headers, bodies, annotation, after, context, null, operation.type);
                index = after - 1;
            }
            continue;
        }
        if (operation.kind.same(actStaticRead)) {
            const value = bindings.expressionValue(declaration, site);
            const binder = value === null ? null : value.binder();
            if (binder === null || !sameTypeId(headers.typeAt(binder), bodies.ops.staticRead.get(operation).variable)
                || !sameTypeId(headers.types().staticDomain(bodies.ops.staticRead.get(operation).variable), operation.type)) {
                throw new Error("Crossed static parameter");
            }
        }
        if (operation.kind.same(actConstantRead)) {
            const binding = bindings.expressionValue(declaration, site);
            const constant = binding === null ? null : binding.constant();
            if (!form.same(formValueName) || constant === null || constant.index() !== bodies.ops.constantRead.get(operation).declaration.index()
                || bindings.definition(constant).index() !== bodies.ops.constantRead.get(operation).definition.index()
                || headers.declaredType(syntax, constant).index() !== operation.type.index()) {
                throw new Error("Crossed constant reference");
            }
        }
        if (operation.kind.same(actLocalRead) || operation.kind.same(actLocalCopy) || operation.kind.same(actLocalPlace)) {
            const binding = bindings.expressionValue(declaration, site);
            const local = bodies.actionAt(bodies.ops.local.get(operation).local);
            const origin = binding === null ? null : binding.local();
            if (!form.same(formValueName) || origin === null
                || origin.index() !== bodies.ops.local.get(operation).local.index() || bodies.ops.local.get(operation).local.index() >= index
                || (local === null || local.type.index() !== bodies.ops.local.get(operation).storage.index())
                || (arrow !== null && bodies.ops.local.get(operation).local.index() < arrow.index() && !captures(bodies, arrow, site, bodies.ops.local.get(operation).local))
                || (operation.kind.same(actLocalPlace) && bodies.ops.local.get(operation).access.read())
                || (operation.kind.same(actLocalPlace) && local.kind.same(actArrowParameter) && bodies.ops.arrow.get(local).access.read())
                || (operation.kind.same(actLocalPlace) && syntax.kind(bodies.ops.local.get(operation).local).same(formConst))) {
                throw new Error("Crossed local use");
            }
        }
        if (form.same(formMember)) {
            const base = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            const selector = syntax.child(site, 1);
            const member = bodies.actionAt(selector);
            if (operation.kind.same(actResourceTarget)) {
                if (base === null || bodies.ops.resourceTarget.get(operation).base.index() !== syntax.child(site, 0).index()
                    || member === null || !member.kind.same(actOperationName) || member.type.index() !== operation.type.index()) throw new Error("Crossed resource operation");
            } else if (operation.kind.same(actPayloadRead) || operation.kind.same(actPayloadCopy) || operation.kind.same(actPayloadPlace)) {
                const types = headers.types();
                const payload = bodies.ops.payload.get(operation);
                if (base === null || member === null || !member.kind.same(actPayloadName) || member.type.index() !== payload.storage.index()
                    || !types.kind(base.type).same(payload.guard === null ? kindShared : kindGuard)
                    || types.argument(base.type, 0).index() !== payload.storage.index()
                    || (payload.guard === null && operation.kind.same(actPayloadPlace))
                    || (payload.guard !== null && (!base.kind.same(actLocalRead) || payload.guard.index() !== bodies.ops.local.get(base).local.index()))) {
                    throw new Error("Crossed protected storage");
                }
            } else if (operation.kind.same(actFinFactory)) {
                if (base === null || !base.kind.same(actFinQualifier) || member === null || !member.kind.same(actFinFactoryName)
                    || !bodies.ops.collection.get(base).collection.same(bodies.ops.collection.get(operation).collection) || !bodies.ops.collection.get(member).collection.same(bodies.ops.collection.get(operation).collection)
                    || member.type.index() !== operation.type.index()) throw new Error("Crossed Fin factory selection");
            } else if (operation.kind.same(actMethodTarget)) {
                const method = bodies.ops.method.get(operation);
                const bound = method.bound;
                const contract = bound === null ? null : bindings.sourceType(bound);
                const owner = base !== null && base.kind.same(actClassQualifier) ? bodies.ops.qualifier.get(base).declaration : contract !== null ? contract.owner
                    : base !== null && (headers.types().kind(base.type).same(kindNominal) || headers.types().kind(base.type).same(kindInterface)) ? headers.types().nominalOwner(base.type) : null;
                if (base === null || member === null || !member.kind.same(actMethodName) || owner === null
                    || !sameMethod(bodies.ops.method.get(member), method)
                    || (bound !== null && (contract === null || !headers.types().kind(base.type).same(kindVariable)
                        || headers.contracts.atHead(bound).receiver.index() !== base.type.index()
                        || (method.actuals === null && !sameTypeId(headers.requirementType(bound, method.declaration), operation.type))))
                    || !selectedArguments(syntax, bindings, method.declaration, method.actuals)
                    || method.base.index() !== syntax.child(site, 0).index()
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
                if (bodies.ops.fieldWrite.get(member).field.index() !== field.field.index()
                    || member.type.index() !== field.storage.index()
                    || (field.place !== null && field.place.storage.index() !== member.type.index())
                    || !sameDeclarationId(bindings.instanceMember(headers.types().nominalOwner(base.type), selector), field.field)) {
                    throw new Error("Crossed field selection");
                }
            }
        }
        if (operation.kind.same(actMethodCall) && syntax.kind(bindings.definition(bodies.ops.methodCall.get(operation).target.declaration)).same(formRequirement)) {
            const types = headers.types();
            const method = bodies.ops.methodCall.get(operation).target;
            const base = bodies.actionAt(method.base);
            if (base === null) throw new Error("Missing requirement receiver");
            const width = bodies.width(context);
            for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
                const owner = bodies.context(new ContextId(context.index() + slot));
                const receiver = bodies.projectType(types, owner.specialization, base.type);
                const signature = bodies.projectType(types, owner.specialization, method.type);
                const entry = bodies.selectedEntry(site, owner, method.declaration);
                if (types.kind(receiver).same(kindInterface)) {
                    if (entry !== null || types.open(receiver) || types.open(signature)
                        || !sameDeclarationId(bindings.parent(method.declaration), types.nominalOwner(receiver))) {
                        throw new Error("Invalid interface endpoint");
                    }
                } else if (method.bound === null || entry === null || bodies.entry(entry).callableType().index() !== signature.index()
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
                || (bodies.ops.slot.get(operation).actuals === null && headers.callableType(syntax, bodies.ops.slot.get(operation).declaration).index() !== bodies.ops.slot.get(operation).signature.index())
                || types.parameterCount(bodies.ops.slot.get(operation).signature) !== 2 || left === null || right === null
                || !((types.kind(left.type).same(kindNominal) && bindings.hasOperator(types.nominalOwner(left.type), group))
                    || (types.kind(right.type).same(kindNominal) && bindings.hasOperator(types.nominalOwner(right.type), group)))
                || (!update && types.resultType(bodies.ops.slot.get(operation).signature).index() !== operation.type.index())) {
                throw new Error("Crossed operator selection");
            }
        }
        if (form.same(formIndex)) {
            const base = bodies.actionAt(syntax.child(site, 0));
            const index = bodies.actionAt(syntax.child(site, 1));
            const types = headers.types();
            if (base === null || index === null || !types.kind(base.type).same(kindFixedArray)
                || (!operation.kind.same(actIndexPlace) && !operation.kind.same(actIndexCopy) && !operation.kind.same(actIndexRead))
                || bodies.ops.index.get(operation).storage.index() !== types.argument(base.type, 0).index()) throw new Error("Crossed element storage");
            if (bodies.ops.index.get(operation).bounded) {
                if (!types.kind(index.type).same(kindFin) || types.extent(index.type).index() !== types.extent(base.type).index()) {
                    throw new Error("Crossed bounded index");
                }
            } else if (!types.kind(index.type).same(kindUInt32) && !types.kind(index.type).same(kindNever)) throw new Error("Invalid array index");
        }
        if (operation.kind.same(actCompound) || operation.kind.same(actOperatorUpdate)) {
            const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            if ((place === null || (!place.kind.same(actPayloadPlace) && !place.kind.same(actIndexPlace) && !place.kind.same(actFieldPlace)
                     && !place.kind.same(actLocalPlace) && !place.kind.same(actParameterPlace)))
                || (operation.kind.same(actCompound) && !headers.types().kind(place.type).same(bodies.ops.arithmetic.get(operation).domain.kind))
                || !headers.types().kind(operation.type).same(kindVoid)) throw new Error("Invalid compound assignment");
        }
        if (form.same(formAssign)) {
            const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            if (place !== null && place.kind.same(actParameterPlace)) {
                if ((!operation.kind.same(actReplaceParameter) && !operation.kind.same(actInitializeParameter) && !operation.kind.same(actConditionalParameterWrite))
                    || bodies.ops.parameter.get(operation).parameter !== bodies.ops.parameter.get(place).parameter || bodies.ops.parameter.get(place).storage.index() !== bodies.ops.parameter.get(operation).storage.index()
                    || !headers.types().kind(operation.type).same(kindVoid) || body === null
                    || (!operation.kind.same(actReplaceParameter) && !headers.types().parameterAccess(body.callableType(), bodies.ops.parameter.get(operation).parameter).owned())) {
                    throw new Error("Invalid parameter write");
                }
            } else if (place !== null && place.kind.same(actLocalPlace)) {
                if ((!operation.kind.same(actInitializeLocal) && !operation.kind.same(actConditionalLocalWrite) && !operation.kind.same(actReplaceLocal))
                    || bodies.ops.local.get(place).local.index() !== bodies.ops.local.get(operation).local.index() || !headers.types().kind(operation.type).same(kindVoid)) {
                    throw new Error("Invalid local write");
                }
            } else if (place !== null && place.kind.same(actPayloadPlace)) {
                if (bodies.ops.payload.get(place).guard === null || !operation.kind.same(actReplacePayload) || !headers.types().kind(operation.type).same(kindVoid)) {
                    throw new Error("Invalid protected write");
                }
            } else if (place !== null && place.kind.same(actIndexPlace)) {
                if (!operation.kind.same(actReplaceIndex) || !headers.types().kind(operation.type).same(kindVoid)) throw new Error("Invalid element write");
            } else if (place === null || !place.kind.same(actFieldPlace) || (!operation.kind.same(actInitializeField) && !operation.kind.same(actConditionalFieldWrite) && !operation.kind.same(actReplaceField))
                || bodies.ops.field.get(place).field.index() !== bodies.ops.fieldWrite.get(operation).field.index() || !headers.types().kind(operation.type).same(kindVoid)
                || (!operation.kind.same(actInitializeField) && syntax.readonlyField(bindings.definition(bodies.ops.field.get(place).field)))) {
                throw new Error("Invalid field write");
            }
        }
        if (operation.kind.same(actClassQualifier)) {
            const value = bindings.expressionValue(declaration, site);
            const owner = value === null ? null : value.classOwner();
            if (owner === null || owner.index() !== bodies.ops.qualifier.get(operation).declaration.index() || !headers.types().kind(operation.type).same(kindVoid)) {
                throw new Error("Crossed class qualifier");
            }
        }
        if (form.same(formThis) && ((arrow !== null && !captures(bodies, arrow, site, bindings.definition(declaration)))
            || (!operation.kind.same(actReceiver) && !operation.kind.same(actReceiverCopy)) || parent === null
            || (operation.kind.same(actReceiverCopy) && !headers.types().nominalCapability(operation.type).implicit())
            || operation.type.index() !== headers.declaredType(syntax, parent).index())) throw new Error("Invalid receiver");
        if (form.same(formConstruct)) {
            const target = syntax.child(site, 0);
            const name = syntax.child(target, 0);
            const binding = bindings.expressionValue(declaration, name);
            const types = headers.types();
            const selected = bodies.actionAt(target);
            const identifier = bodies.actionAt(name);
            if (selected === null || selected.type.index() !== operation.type.index()
                || identifier === null || identifier.type.index() !== operation.type.index()
                || types.argumentCount(operation.type) !== syntax.childCount(target) - 1) {
                throw new Error("Crossed construction type");
            }
            if (operation.kind.same(actResourceBuild)) {
                const resource = bindings.coreValue(binding);
                if (resource === null || !resource.isResource() || !resource.id.same(bodies.ops.resource.get(operation).resource)
                    || !resource.resourceKind().same(bodies.ops.resource.get(operation).resourceKind) || !selected.kind.same(actResourceConstructor) || !identifier.kind.same(actResourceName)
                    || !bodies.ops.resource.get(operation).resourceKind.same(types.kind(operation.type)) || types.resultType(bodies.ops.resource.get(operation).signature).index() !== operation.type.index()
                    || syntax.argumentCount(site) !== 1 || !types.parameterAccess(bodies.ops.resource.get(operation).signature, 0).owned()) {
                    throw new Error("Crossed resource constructor");
                }
            } else if (operation.kind.same(actFixedArrayZero) || operation.kind.same(actFixedArrayElements)) {
                const collection = bindings.coreValue(binding);
                if (collection === null || !collection.isCollection() || collection.name !== "FixedArray"
                    || !collection.id.same(bodies.ops.array.get(operation).collection) || !types.kind(operation.type).same(kindFixedArray)
                    || !selected.kind.same(actArrayTarget) || !identifier.kind.same(actArrayName)
                    || !bodies.ops.collection.get(selected).collection.same(bodies.ops.array.get(operation).collection) || !bodies.ops.collection.get(identifier).collection.same(bodies.ops.array.get(operation).collection)
                    || (operation.kind.same(actFixedArrayZero)) !== (syntax.argumentCount(site) === 0)) {
                    throw new Error("Crossed array construction");
                }
            } else {
                const owner = binding === null ? null : binding.classOwner();
                if (!operation.kind.same(actConstruct) || !selected.kind.same(actConstructorTarget) || !identifier.kind.same(actConstructorName)
                    || owner === null || types.nominalOwner(operation.type).index() !== owner.index()) {
                    throw new Error("Crossed class construction");
                }
                const initializer = bindings.initializer(owner);
                const actual = bodies.ops.construction.get(operation).initializer;
                if (initializer === null) {
                    if (actual !== null || syntax.childCount(site) !== 1) throw new Error("Invalid default construction");
                } else if (actual === null || actual.declaration.index() !== initializer.index()
                    || types.parameterCount(actual.signature) !== syntax.childCount(site) - 1
                    || !types.kind(types.resultType(actual.signature)).same(kindVoid)
                    || (syntax.restricted(bindings.definition(initializer)) && (parent === null || parent.index() !== owner.index()))
                    || (types.argumentCount(operation.type) === 0
                        && actual.signature.index() !== headers.callableType(syntax, initializer).index())) {
                    throw new Error("Wrong class initializer");
                }
            }
            for (let slot: uint32 = 0; slot < types.argumentCount(operation.type); slot += 1) {
                const argument = syntax.child(target, slot + 1);
                checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(argument), context, null,
                    types.argument(operation.type, slot));
            }
            index = syntax.subtreeEnd(target) - 1;
            continue;
        }
        if (operation.kind.same(actLiteralSign)) {
            if (!form.same(formUnaryPlus) && !form.same(formUnaryMinus)) throw new Error("Missing source sign");
            const operand = syntax.ungroup(syntax.child(site, 0));
            const literal = bodies.actionAt(operand);
            if (literal === null || !literal.kind.same(actNumeric) || operation.type.index() !== literal.type.index()) {
                throw new Error("Sign without its selected literal");
            }
        }
        if (operation.kind.same(actAwait) || operation.kind.same(actYield)) {
            const modifier = syntax.functionModifier(bindings.definition(declaration));
            const operand = bodies.actionAt(syntax.child(site, 0));
            const types = headers.types();
            if (!form.same(operation.kind.same(actAwait) ? formAwait : formYield) || arrow !== null || body === null || operand === null
                || modifier === null || !modifier.permits(form)) throw new Error("Crossed suspension");
            if (bodies.ops.suspension.get(operation).reached() && types.kind(operand.type).same(kindNever)) throw new Error("Unreachable suspension");
            for (let index: uint32 = 0; index < bodies.ops.suspension.get(operation).count(); index += 1) {
                const holding = bodies.ops.suspension.get(operation).at(index);
                if (holding.cut.index() !== site.index()) throw new Error("Crossed continuation");
                const input = bodies.actionIn(holding.source, context);
                if (!holding.prepared) {
                    if (input === null ? !bodies.hasHeader(holding.source, context, headerParameter)
                        : !input.kind.same(actBindLocal) && !input.kind.same(actDeclareLocal) && !input.kind.same(actCatchParameter)) {
                        throw new Error("Missing continuation binding");
                    }
                } else if (input === null || syntax.subtreeEnd(holding.source) > site.index()) {
                    throw new Error("Unprepared continuation operand");
                }
            }
            if (operation.kind.same(actAwait)) {
                const input = types.kind(operand.type);
                if ((!input.same(kindTask) && !input.same(kindNever))
                    || (input.same(kindNever) ? operand.type : types.argument(operand.type, 0)).index() !== operation.type.index()) {
                    throw new Error("Wrong completion payload");
                }
            } else if (!types.kind(operation.type).same(kindVoid) || !types.kind(headers.resultType(syntax, declaration)).same(kindSequence)) {
                throw new Error("Wrong generator result");
            }
        }
        if (operation.kind.same(actReturn)) {
            const closure = arrow === null ? null : bodies.actionAt(arrow);
            const result = closure === null ? body === null ? null : body.resultType() : headers.types().resultType(closure.type);
            if (!sameTypeId(operation.type, result)) throw new Error("Wrong return type");
        }
        if (operation.kind.same(actMethodCall) || operation.kind.same(actSourceCall) || operation.kind.same(actExternalCall) || operation.kind.same(actResourceCall) || operation.kind.same(actValueCall)
            || operation.kind.same(actTypeTest) || operation.kind.same(actExplicitCopy) || operation.kind.same(actConvert) || operation.kind.same(actFinFrom)) {
            if (!syntax.kind(site).same(formCall)) throw new Error("Not a call site");
            const callee = syntax.child(site, 0);
            const signature = operation.kind.same(actValueCall) ? bodies.ops.valueCall.get(operation).signature : bodies.ops.targetType(operation);
            if (!sameTypeId(bodies.actionTypeAt(callee), signature)
                || headers.types().parameterCount(signature) !== syntax.argumentCount(site)
                || headers.types().resultType(signature).index() !== operation.type.index()) {
                throw new Error("Crossed invocation signature");
            }
            if (operation.kind.same(actValueCall) && bodies.ops.valueCall.get(operation).exclusiveCount() !== 0) {
                let first = callee.index();
                const limit = syntax.subtreeEnd(callee);
                for (let slot: uint32 = 0; slot < bodies.ops.valueCall.get(operation).exclusiveCount(); slot += 1) {
                    const supplier = bodies.ops.valueCall.get(operation).exclusiveAt(slot);
                    if (supplier.index() < first || supplier.index() >= limit || bodies.actionAt(supplier) === null) {
                        throw new Error("Crossed exclusive callable");
                    }
                    first = supplier.index() + 1;
                }
            }
            if (operation.kind.same(actFinFrom)) {
                const list = syntax.typeArguments(site);
                const types = headers.types();
                if (list === null || syntax.childCount(list) !== 1 || !bodies.ops.finFrom.get(operation).target.kind.same(actFinFactory)
                    || !sameCore(bindings.finFactory(declaration, site), bodies.ops.finFrom.get(operation).target.collection)
                    || syntax.argumentCount(site) !== 1 || !types.kind(types.parameterType(signature, 0)).same(kindUInt32)
                    || !types.kind(operation.type).same(kindUnion) || types.alternativeCount(operation.type) !== 2) {
                    throw new Error("Invalid Fin factory call");
                }
                const node = syntax.child(list, 0);
                const extent = bodies.actionTypeAt(node) ?? headers.typeAt(node);
                const absent: uint32 = types.kind(types.alternative(operation.type, 0)).same(kindAbsence) ? 0 : 1;
                const bounded = types.alternative(operation.type, absent === 0 ? 1 : 0);
                if (!types.kind(types.alternative(operation.type, absent)).same(kindAbsence) || !types.kind(bounded).same(kindFin)
                    || extent === null || types.argument(bounded, 0).index() !== extent.index()) throw new Error("Crossed Fin extent");
            }
            if (!operation.kind.same(actValueCall) && !sameCallee(bodies.ops, bodies.actionAt(syntax.ungroup(callee)), operation)) {
                throw new Error("Wrong source endpoint");
            }
            if (operation.kind.same(actExternalCall)
                && (bodies.ops.externalCall.get(operation).acknowledgement !== null) !== syntax.external(headers.external.selected(syntax, bodies.ops.externalCall.get(operation).target.declaration)).unsafe()) {
                throw new Error("Crossed external call");
            }
            if (operation.kind.same(actMethodCall) || operation.kind.same(actSourceCall) || operation.kind.same(actExternalCall)) {
                const list = syntax.typeArguments(site);
                if (list !== null) {
                    const actuals = selectedTypeArguments(bodies.ops, operation);
                    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                        const node = syntax.child(list, slot);
                        const actual = actuals === null ? null : headers.types().substitutionArgument(actuals, slot);
                        const term = bodies.actionTypeAt(node) ?? headers.typeAt(node);
                        if (actual === null || !sameTypeId(term, actual)) throw new Error("Crossed explicit argument");
                    }
                }
            }
        }
        if (operation.kind.same(actMoveTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.moveTarget.get(operation).operation)) {
            throw new Error("Crossed move intrinsic");
        }
        if (operation.kind.same(actExplicitMove) || operation.kind.same(actMoveClosure)) {
            if (!form.same(formCall) || syntax.childCount(site) !== 2
                || !sameCallee(bodies.ops, bodies.actionAt(syntax.ungroup(syntax.child(site, 0))), operation)) {
                throw new Error("Wrong move target");
            }
            const leaf = syntax.ungroup(syntax.argument(site, 0));
            if (operation.kind.same(actMoveClosure)) {
                const selection = bodies.actionAt(leaf);
                if (selection === null || selection.type.index() !== operation.type.index()) throw new Error("Wrong move operand");
                if (!selection.kind.same(actClosure) || !bodies.ops.closure.get(selection).moving || !syntax.kind(leaf).same(formArrow)) {
                    throw new Error("Missing moving literal");
                }
                moving = leaf;
                continue;
            }
            checkMovedOwner(syntax, bindings, headers, bodies, declaration, body, leaf, operation.type);
        }
        if (operation.kind.same(actComptimeTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.comptimeTarget.get(operation).operation)) {
            throw new Error("Crossed comptime intrinsic");
        }
        if (operation.kind.same(actComptime)) {
            const required: uint32 = template ? bodies.width(context) - 1 : 1;
            if (!form.same(formCall) || syntax.childCount(site) !== 2 || (bodies.ops.comptime.get(operation).ready(0) === null) !== template
                || bodies.ops.comptime.get(operation).resolvedCount() !== required
                || !sameCallee(bodies.ops, bodies.actionAt(syntax.ungroup(syntax.child(site, 0))), operation)
                || !sameTypeId(bodies.actionTypeAt(syntax.argument(site, 0)), operation.type)) {
                throw new Error("Unresolved comptime expression");
            }
        }
        if (operation.kind.same(actOverflowTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.overflow.get(operation).scope)) {
            throw new Error("Crossed overflow intrinsic");
        }
        if (operation.kind.same(actCheckOverflow)) {
            const callee = syntax.ungroup(syntax.child(site, 0));
            const target = bodies.actionAt(callee);
            if (target === null || !target.kind.same(actOverflowTarget) || !bodies.ops.overflow.get(target).scope.same(bodies.ops.overflow.get(operation).scope)
                || syntax.childCount(site) !== 2 || !sameTypeId(bodies.actionTypeAt(syntax.child(site, 1)), operation.type)) {
                throw new Error("Wrong checked expression");
            }
        }
        if (operation.kind.same(actTypeTest)) {
            const list = syntax.typeArguments(site);
            const signature = bodies.ops.test.get(operation).target.type;
            if (list === null || syntax.childCount(list) !== 1
                || !sameTypeId(headers.typeAt(syntax.child(list, 0)), bodies.ops.test.get(operation).target.pattern)
                || !headers.types().kind(operation.type).same(kindBoolean)
                || syntax.argumentCount(site) !== 1 || !headers.types().parameterAccess(signature, 0).read()
                || !sameTypeId(bodies.actionTypeAt(syntax.argument(site, 0)), headers.types().parameterType(signature, 0))) {
                throw new Error("Crossed type test");
            }
        }
        if (operation.kind.same(actPatternTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.patternTarget.get(operation).operation)) {
            throw new Error("Crossed pattern intrinsic");
        }
        if (operation.kind.same(actCopyTarget)) {
            const types = headers.types();
            if (!sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.copyTarget.get(operation).operation) || types.parameterCount(operation.type) !== 1
                || !types.parameterAccess(operation.type, 0).read()
                || types.parameterType(operation.type, 0).index() !== types.resultType(operation.type).index()) {
                throw new Error("Crossed copy operation");
            }
        }
        if (operation.kind.same(actConversionTarget)) {
            const receiver = bindings.coreValue(bindings.expressionValue(declaration, site));
            if (receiver === null || !receiver.isScalar() || !receiver.id.same(bodies.ops.conversionTarget.get(operation).scalar) || !receiver.domain().same(bodies.ops.conversionTarget.get(operation).domain)
                || !headers.types().kind(headers.types().resultType(operation.type)).same(bodies.ops.conversionTarget.get(operation).domain.kind)) {
                throw new Error("Crossed scalar conversion");
            }
        }
        if (operation.kind.same(actFunctionValue) || operation.kind.same(actFunctionTarget)
            || operation.kind.same(actExternalValue) || operation.kind.same(actExternalTarget)) {
            const value = operation.kind.same(actFunctionValue) || operation.kind.same(actExternalValue);
            const definition = bindings.definition(bodies.ops.named.get(operation).declaration);
            const external = headers.external.lookup(definition);
            const target = bindings.expressionValue(declaration, site);
            const family = target === null ? null : target.family;
            if (family === null || (value && (family.count() !== 1 || external !== null && syntax.external(external).unsafe()))
                || (external !== null) !== (operation.kind.same(actExternalValue) || operation.kind.same(actExternalTarget))
                || bindings.overload(family, bodies.ops.named.get(operation).slot).index() !== bodies.ops.named.get(operation).declaration.index()
                || !selectedArguments(syntax, bindings, bodies.ops.named.get(operation).declaration, bodies.ops.named.get(operation).actuals)
                || (bodies.ops.named.get(operation).actuals === null && ((external === null && bodies.entryFor(bodies.ops.named.get(operation).declaration) === null)
                    || operation.type.index() !== headers.callableType(syntax, bodies.ops.named.get(operation).declaration).index()))
                || (bodies.ops.named.get(operation).actuals !== null && value)) {
                throw new Error("Crossed function value");
            }
        }
        if ((operation.kind.same(actReplaceParameter) || operation.kind.same(actInitializeParameter) || operation.kind.same(actConditionalParameterWrite))
            && !form.same(formAssign)) throw new Error("Crossed parameter replacement");
        if (operation.kind.same(actParameterRead) || operation.kind.same(actParameterCopy) || operation.kind.same(actParameterPlace)) {
            if (body === null || (arrow !== null && !captures(bodies, arrow, site, syntax.parameter(bindings.definition(declaration), bodies.ops.parameter.get(operation).parameter)))) {
                throw new Error("Unexpected declaration parameter");
            }
            if (operation.kind.same(actParameterPlace)
                && headers.types().parameterAccess(body.callableType(), bodies.ops.parameter.get(operation).parameter).read()) {
                throw new Error("Read parameter used as writable storage");
            }
            const expected = headers.types().parameterType(body.callableType(), bodies.ops.parameter.get(operation).parameter);
            const target = bindings.expressionValue(declaration, site);
            const position = target === null ? null : target.slot();
            if (position === null || position !== bodies.ops.parameter.get(operation).parameter
                || expected.index() !== bodies.ops.parameter.get(operation).storage.index()) throw new Error("Crossed parameter access");
        }
    }
    return nested;
}
