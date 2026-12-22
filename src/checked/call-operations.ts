import { is, Error, type uint32 } from "../platform/core.js";
import { type Family } from "../names/symbol.js";
import { Kind, scalarDomain, kindAbsence, kindBoolean, kindFin, kindNever, kindSequence, kindTask,
    kindUInt32, kindUnion, kindVoid } from "../types/domains.js";
import { legacyArgument, legacyArgumentCount, legacyFunctionModifier, legacyKind, legacyTypeArguments,
    legacyUngroup, type SyntaxForm, formAwait, formCall, formYield, permitsSuspension } from "../syntax/legacy.js";
import { actAwait, actBindLocal, actCatchParameter, actCheckOverflow, actComptime, actComptimeTarget,
    actConversionTarget, actConvert, actCopyTarget, actDeclareLocal, actExplicitCopy, actExternalCall,
    actExternalTarget, actExternalValue, actFinFactory, actFinFrom, actFunctionTarget, actFunctionValue,
    actMethodCall, actOverflowTarget, actPatternTarget, actResourceCall, actReturn, actSourceCall, actTypeTest,
    actValueCall, actYield } from "../check/action-kinds.js";
import { headerParameter } from "../check/header-uses.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies, CheckedBody } from "../check/body-data.js";
import { selectedTypeArguments } from "../check/call-targets.js";
import type { Action } from "../check/action-columns.js";
import { type ContextId } from "../base/ids.js";
import { sameTypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { sameCore, sameCallee, selectedArguments } from "./operation-targets.js";

export function checkSuspension(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, site: NodeId, operation: Action, form: SyntaxForm,
    arrow: NodeId | null, body: CheckedBody | null): void {
    if (operation.kind.same(actAwait) || operation.kind.same(actYield)) {
        const modifier = legacyFunctionModifier(syntax, bindings.definition(declaration));
        const operand = bodies.actionAt(syntax.child(site, 0));
        const types = headers.types();
        if (!form.same(operation.kind.same(actAwait) ? formAwait : formYield) || arrow !== null || body === null || operand === null
            || modifier === null || !permitsSuspension(modifier, form)) throw new Error("Crossed suspension");
        if (bodies.ops.suspension.get(operation).reached() && types.kind(operand.type).same(kindNever)) throw new Error("Unreachable suspension");
        for (let index: uint32 = 0; index < bodies.ops.suspension.get(operation).count(); index += 1) {
            const holding = bodies.ops.suspension.get(operation).at(index);
            if (holding.cut.position !== site.position) throw new Error("Crossed continuation");
            const input = bodies.actionIn(holding.source, context);
            if (!holding.prepared) {
                if (input === null ? !bodies.hasHeader(holding.source, context, headerParameter)
                    : !input.kind.same(actBindLocal) && !input.kind.same(actDeclareLocal) && !input.kind.same(actCatchParameter)) {
                    throw new Error("Missing continuation binding");
                }
            } else if (input === null || syntax.subtreeEnd(holding.source) > site.position) {
                throw new Error("Unprepared continuation operand");
            }
        }
        if (operation.kind.same(actAwait)) {
            const input = types.kind(operand.type);
            if ((!input.same(kindTask) && !input.same(kindNever))
                || (input.same(kindNever) ? operand.type : types.argument(operand.type, 0)).position !== operation.type.position) {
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
}

export function checkCall(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, site: NodeId, operation: Action): void {
    if (operation.kind.same(actMethodCall) || operation.kind.same(actSourceCall) || operation.kind.same(actExternalCall) || operation.kind.same(actResourceCall) || operation.kind.same(actValueCall)
        || operation.kind.same(actTypeTest) || operation.kind.same(actExplicitCopy) || operation.kind.same(actConvert) || operation.kind.same(actFinFrom)) {
        if (!legacyKind(syntax, site).same(formCall)) throw new Error("Not a call site");
        const callee = syntax.child(site, 0);
        const signature = operation.kind.same(actValueCall) ? bodies.ops.valueCall.get(operation).signature : bodies.ops.targetType(operation);
        if (!sameTypeId(bodies.actionTypeAt(callee), signature)
            || headers.types().parameterCount(signature) !== legacyArgumentCount(syntax, site)
            || headers.types().resultType(signature).position !== operation.type.position) {
            throw new Error("Crossed invocation signature");
        }
        if (operation.kind.same(actValueCall) && bodies.ops.valueCall.get(operation).exclusiveCount() !== 0) {
            let first = callee.position;
            const limit = syntax.subtreeEnd(callee);
            for (let slot: uint32 = 0; slot < bodies.ops.valueCall.get(operation).exclusiveCount(); slot += 1) {
                const supplier = bodies.ops.valueCall.get(operation).exclusiveAt(slot);
                if (supplier.position < first || supplier.position >= limit || bodies.actionAt(supplier) === null) {
                    throw new Error("Crossed exclusive callable");
                }
                first = supplier.position + 1;
            }
        }
        if (operation.kind.same(actFinFrom)) {
            const list = legacyTypeArguments(syntax, site);
            const types = headers.types();
            if (list === null || syntax.childCount(list) !== 1 || !bodies.ops.finFrom.get(operation).target.kind.same(actFinFactory)
                || !sameCore(bindings.finFactory(site), bodies.ops.finFrom.get(operation).target.collection)
                || legacyArgumentCount(syntax, site) !== 1 || !types.kind(types.parameterType(signature, 0)).same(kindUInt32)
                || !types.kind(operation.type).same(kindUnion) || types.alternativeCount(operation.type) !== 2) {
                throw new Error("Invalid Fin factory call");
            }
            const node = syntax.child(list, 0);
            const extent = bodies.actionTypeAt(node) ?? headers.typeAt(node);
            const absent: uint32 = types.kind(types.alternative(operation.type, 0)).same(kindAbsence) ? 0 : 1;
            const bounded = types.alternative(operation.type, absent === 0 ? 1 : 0);
            if (!types.kind(types.alternative(operation.type, absent)).same(kindAbsence) || !types.kind(bounded).same(kindFin)
                || extent === null || types.argument(bounded, 0).position !== extent.position) throw new Error("Crossed Fin extent");
        }
        if (!operation.kind.same(actValueCall) && !sameCallee(bodies.ops, bodies.actionAt(legacyUngroup(syntax, callee)), operation)) {
            throw new Error("Wrong source endpoint");
        }
        if (operation.kind.same(actExternalCall)
            && (bodies.ops.externalCall.get(operation).acknowledgement !== null) !== syntax.external(headers.external.selected(syntax, bodies.ops.externalCall.get(operation).target.declaration)).effects.unsafe) {
            throw new Error("Crossed external call");
        }
        if (operation.kind.same(actMethodCall) || operation.kind.same(actSourceCall) || operation.kind.same(actExternalCall)) {
            const list = legacyTypeArguments(syntax, site);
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
}

export function checkIntrinsic(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, site: NodeId, operation: Action, form: SyntaxForm,
    template: boolean): void {
    if (operation.kind.same(actComptimeTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.comptimeTarget.get(operation).operation)) {
        throw new Error("Crossed comptime intrinsic");
    }
    if (operation.kind.same(actComptime)) {
        const required: uint32 = template ? bodies.width(context) - 1 : 1;
        if (!form.same(formCall) || syntax.childCount(site) !== 2 || (bodies.ops.comptime.get(operation).ready(0) === null) !== template
            || bodies.ops.comptime.get(operation).resolvedCount() !== required
            || !sameCallee(bodies.ops, bodies.actionAt(legacyUngroup(syntax, syntax.child(site, 0))), operation)
            || !sameTypeId(bodies.actionTypeAt(legacyArgument(syntax, site, 0)), operation.type)) {
            throw new Error("Unresolved comptime expression");
        }
    }
    if (operation.kind.same(actOverflowTarget) && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), bodies.ops.overflow.get(operation).scope)) {
        throw new Error("Crossed overflow intrinsic");
    }
    if (operation.kind.same(actCheckOverflow)) {
        const callee = legacyUngroup(syntax, syntax.child(site, 0));
        const target = bodies.actionAt(callee);
        if (target === null || !target.kind.same(actOverflowTarget) || !bodies.ops.overflow.get(target).scope.same(bodies.ops.overflow.get(operation).scope)
            || syntax.childCount(site) !== 2 || !sameTypeId(bodies.actionTypeAt(syntax.child(site, 1)), operation.type)) {
            throw new Error("Wrong checked expression");
        }
    }
    if (operation.kind.same(actTypeTest)) {
        const list = legacyTypeArguments(syntax, site);
        const signature = bodies.ops.test.get(operation).target.type;
        if (list === null || syntax.childCount(list) !== 1
            || !sameTypeId(headers.typeAt(syntax.child(list, 0)), bodies.ops.test.get(operation).target.pattern)
            || !headers.types().kind(operation.type).same(kindBoolean)
            || legacyArgumentCount(syntax, site) !== 1 || !headers.types().parameterAccess(signature, 0).read()
            || !sameTypeId(bodies.actionTypeAt(legacyArgument(syntax, site, 0)), headers.types().parameterType(signature, 0))) {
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
            || types.parameterType(operation.type, 0).position !== types.resultType(operation.type).position) {
            throw new Error("Crossed copy operation");
        }
    }
    if (operation.kind.same(actConversionTarget)) {
        const receiver = bindings.coreValue(bindings.expressionValue(declaration, site));
        if (receiver === null || !receiver.isScalar() || !receiver.id.same(bodies.ops.conversionTarget.get(operation).scalar) || !scalarDomain(receiver).same(bodies.ops.conversionTarget.get(operation).domain)
            || !headers.types().kind(headers.types().resultType(operation.type)).same(new Kind(bodies.ops.conversionTarget.get(operation).domain))) {
            throw new Error("Crossed scalar conversion");
        }
    }
    if (operation.kind.same(actFunctionValue) || operation.kind.same(actFunctionTarget)
        || operation.kind.same(actExternalValue) || operation.kind.same(actExternalTarget)) {
        const value = operation.kind.same(actFunctionValue) || operation.kind.same(actExternalValue);
        const definition = bindings.definition(bodies.ops.named.get(operation).declaration);
        const external = headers.external.lookup(definition);
        const target = bindings.expressionValue(declaration, site);
        const family = is<Family>(target) ? target : null;
        if (family === null || (value && (family.count() !== 1 || external !== null && syntax.external(external).effects.unsafe))
            || (external !== null) !== (operation.kind.same(actExternalValue) || operation.kind.same(actExternalTarget))
            || bindings.overload(family, bodies.ops.named.get(operation).slot).position !== bodies.ops.named.get(operation).declaration.position
            || !selectedArguments(syntax, bindings, bodies.ops.named.get(operation).declaration, bodies.ops.named.get(operation).actuals)
            || (bodies.ops.named.get(operation).actuals === null && ((external === null && bodies.entryFor(bodies.ops.named.get(operation).declaration) === null)
                || operation.type.position !== headers.callableType(syntax, bodies.ops.named.get(operation).declaration).position))
            || (bodies.ops.named.get(operation).actuals !== null && value)) {
            throw new Error("Crossed function value");
        }
    }
}
