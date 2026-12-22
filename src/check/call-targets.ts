import { actConstruct, actConvert, actExplicitCopy, actExternalCall, actExternalTarget, actFinFrom, actFunctionTarget,
    actMethodCall, actMethodName, actMethodTarget, actOperatorCall, actOperatorUpdate, actResourceBuild,
    actResourceCall, actSourceCall, actTypeTest, actValueCall } from "./action-kinds.js";
import { type Environment } from "../types/environments.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { Error } from "../platform/core.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";

export function sourceDeclaration(ops: Actions, action: Action): DeclarationId | null {
    if (action.kind.same(actSourceCall)) return ops.sourceCall.get(action).target.declaration;
    if (action.kind.same(actMethodCall)) return ops.methodCall.get(action).target.declaration;
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) return ops.slot.get(action).declaration;
    if (action.kind.same(actConstruct)) {
        const initializer = ops.construction.get(action).initializer;
        if (initializer !== null) return initializer.declaration;
    }
    return null;
}

export function selectedTypeArguments(ops: Actions, action: Action): Environment | null {
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)
        || action.kind.same(actMethodTarget) || action.kind.same(actMethodName)
        || action.kind.same(actFunctionTarget) || action.kind.same(actExternalTarget)) return ops.actualsOf(action);
    if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall)) return ops.functionTarget(action).actuals;
    if (action.kind.same(actMethodCall)) return ops.methodCall.get(action).target.actuals;
    throw new Error("No named selection");
}

export function selectedSignature(ops: Actions, action: Action): TypeId | null {
    if (action.kind.same(actFinFrom) || action.kind.same(actMethodCall) || action.kind.same(actSourceCall)
        || action.kind.same(actResourceCall) || action.kind.same(actExternalCall) || action.kind.same(actTypeTest)
        || action.kind.same(actExplicitCopy) || action.kind.same(actConvert)) {
        return ops.targetType(action);
    }
    if (action.kind.same(actConstruct)) {
        const initializer = ops.construction.get(action).initializer;
        return initializer === null ? null : initializer.signature;
    }
    if (action.kind.same(actResourceBuild) || action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)
        || action.kind.same(actValueCall)) {
        return ops.signatureOf(action);
    }
    return null;
}
