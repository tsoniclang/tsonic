import { legacyIsTemplate, legacyKind, legacyReadonlyField, legacyTypeParameterCount, legacyUngroup,
    formConst, formMethod } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { actArrowParameter, actClosure, actComptime, actComptimeTarget, actConversionTarget, actConvert,
    actCopyTarget, actExplicitCopy, actExplicitMove, actExternalCall, actFieldRead, actFinFactory, actFinFrom,
    actLocalRead, actMethodCall, actMethodTarget, actMoveClosure, actMoveTarget, actParameterRead, actPatternTarget,
    actReceiver, actResourceCall, actResourceTarget, actSourceCall, actTypeTest } from "../check/action-kinds.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies, CheckedBody } from "../check/body-data.js";
import type { CapturePlan } from "../check/environment.js";
import type { Action } from "../check/action-columns.js";
import type { Actions } from "../check/operations.js";
import type { MethodSelection } from "../check/call-actions.js";
import { type CoreDeclaration, type CoreId } from "../names/core.js";
import { type ContextId, type ContextDomain } from "../base/ids.js";
import { sameTypeId, type TypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type Environment } from "../types/environments.js";

export function captures(bodies: Bodies, arrow: NodeId, occurrence: NodeId, root: NodeId): boolean {
    const closure = bodies.actionAt(arrow);
    if (closure === null || !closure.kind.same(actClosure)) return false;
    const captures: borrow<CapturePlan | null> = bodies.ops.closure.get(closure).captures;
    if (captures === null) return false;
    const slot = captures.position(occurrence);
    return slot !== null && captures.at(slot).root.position === root.position;
}

export function sameCore(actual: CoreDeclaration | null, expected: CoreId): boolean {
    return actual !== null && actual.id.same(expected);
}

function sameArguments(left: Environment | null, right: Environment | null): boolean {
    return left === null ? right === null : right !== null && left.scope === right.scope;
}

export function sameMethod(left: MethodSelection, right: MethodSelection): boolean {
    return left.type.position === right.type.position && left.declaration.position === right.declaration.position
        && left.base.position === right.base.position
        && (left.access === null ? right.access === null : right.access !== null && left.access.same(right.access))
        && (left.bound === null ? right.bound === null : right.bound !== null && left.bound.position === right.bound.position)
        && sameArguments(left.actuals, right.actuals);
}

export function sameCallee(ops: Actions, actual: Action | null, call: Action): boolean {
    if (actual === null || actual.type.position !== ops.targetType(call).position) return false;
    if (call.kind.same(actMethodCall)) {
        return actual.kind.same(actMethodTarget) && sameMethod(ops.method.get(actual), ops.methodCall.get(call).target);
    }
    if (call.kind.same(actSourceCall) || call.kind.same(actExternalCall)) {
        const target = ops.functionTarget(call);
        if (!actual.kind.same(target.kind)) return false;
        const selected = ops.named.get(actual);
        return selected.declaration.position === target.declaration.position && selected.slot === target.slot
            && sameArguments(selected.actuals, target.actuals);
    }
    if (call.kind.same(actResourceCall)) return actual.kind.same(actResourceTarget) && ops.resourceTarget.get(actual).operation.same(ops.resourceCall.get(call).target.operation)
        && ops.resourceTarget.get(actual).base.position === ops.resourceCall.get(call).target.base.position;
    if (call.kind.same(actTypeTest)) return actual.kind.same(actPatternTarget) && ops.patternTarget.get(actual).operation.same(ops.test.get(call).target.operation)
        && ops.patternTarget.get(actual).pattern.position === ops.test.get(call).target.pattern.position;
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

export function selectedArguments(syntax: Syntax, bindings: Bindings, declaration: DeclarationId, actuals: Environment | null): boolean {
    const arity = legacyTypeParameterCount(syntax, bindings.definition(declaration));
    if (actuals === null) return arity === 0;
    return actuals.owner.position === declaration.position && actuals.self === null && actuals.count === arity;
}

export function checkSourceEndpoint(syntax: Syntax, headers: Headers, bodies: Bodies, context: ContextId, site: NodeId,
    declaration: DeclarationId, signature: TypeId, receiver: TypeId | null, inputs: Environment | null): void {
    const types = headers.types();
    const generic = legacyIsTemplate(syntax, declaration.position);
    const width: uint32 = generic ? bodies.width(context) : 1;
    for (let slot: uint32 = 0; slot < width; slot += 1) {
        const caller = bodies.context(new Id<ContextDomain>(context.position + slot));
        const selected = bodies.selectedEntry(site, caller, declaration);
        const source = caller.specialization;
        if (generic && source === null && legacyIsTemplate(syntax, caller.declaration.position)) {
            if (selected !== null) throw new Error("Executable entry in symbolic call");
            continue;
        }
        if (selected === null) throw new Error("Missing executable entry");
        const entry = bodies.entry(selected);
        const expected = bodies.projectType(types, source, signature);
        if (entry.declaration().position !== declaration.position || entry.callableType().position !== expected.position) {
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
            if (argument.position !== instance.argument(types, index).position) throw new Error("Crossed executable argument");
        }
    }
}

export function checkMovedOwner(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies, declaration: DeclarationId,
    body: CheckedBody | null, leaf: NodeId, type: TypeId): void {
    let node = leaf;
    while (true) {
        const selection = bodies.actionAt(node);
        const projected = node.position !== leaf.position;
        if (!projected && (selection === null || selection.type.position !== type.position)) throw new Error("Wrong move operand");
        if (selection === null) throw new Error("Missing move owner");
        if (selection.kind.same(actFieldRead)) {
            if (bodies.ops.field.get(selection).place === null || (projected && selection.type.position !== bodies.ops.field.get(selection).storage.position)
                || legacyReadonlyField(syntax, bindings.definition(bodies.ops.field.get(selection).field))) throw new Error("Invalid field move");
            node = legacyUngroup(syntax, syntax.child(node, 0));
            continue;
        }
        if (selection.kind.same(actReceiver)) {
            if (!legacyKind(syntax, bindings.definition(declaration)).same(formMethod) || !headers.receiverAccess(syntax, declaration).owned()) {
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
        if (projected && (selection.type.position !== bodies.ops.storageOf(selection).position
            || (selection.kind.same(actLocalRead) && legacyKind(syntax, bodies.ops.local.get(selection).local).same(formConst)))) throw new Error("Invalid field owner");
        return;
    }
}
