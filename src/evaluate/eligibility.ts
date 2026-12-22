import { legacyFunctionModifier, legacyKind, formConst } from "../syntax/legacy.js";
import { kindAbsence, kindBoolean, kindError, kindString } from "../model/type-kinds.js";
import { actAbsence, actAndThen, actArithmetic, actBindLocal, actCheckOverflow, actClosure, actCoalesce, actCompound,
    actComptime, actConditional, actConditionalFieldWrite, actConditionalLocalWrite, actConditionalParameterWrite,
    actConstantRead, actConstruct, actConvert, actDeclareLocal, actDiscard, actEqual, actExplicitCopy,
    actExplicitMove, actFalse, actFieldCopy, actFieldPlace, actFieldRead, actFinFrom, actFixedArrayElements,
    actFixedArrayZero, actFunctionValue, actGroup, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField,
    actInitializeLocal, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalPlace, actLocalRead,
    actMethodCall, actMoveClosure, actNot, actNotEqual, actNumeric, actOperatorCall, actOperatorUpdate, actOrElse,
    actParameterCopy, actParameterPlace, actParameterRead, actReceiver, actReceiverCopy, actReplaceField,
    actReplaceIndex, actReplaceLocal, actReplaceParameter, actResourceBuild, actSourceCall, actStaticRead, actString,
    actTrue, actTypeTest, actValueCall } from "../check/action-kinds.js";
import type { Instances } from "../check/instances.js";
import type { Action } from "../check/action-columns.js";
import type { Actions } from "../check/operations.js";
import type { LocalAction } from "../check/storage-actions.js";
import { type InstanceId } from "../base/ids.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";

export function scalarOwner(syntax: Syntax, types: Types, action: LocalAction, instances: Instances, instance: InstanceId | null): boolean {
    if (!legacyKind(syntax, action.local).same(formConst) || !action.access.value()) return false;
    const kind = types.kind(instance === null ? action.storage : instances.request(instance).type(types, action.storage));
    return kind.numeric() || kind.same(kindString) || kind.same(kindBoolean) || kind.same(kindAbsence);
}

export function eligible(ops: Actions, syntax: Syntax, types: Types, action: Action, required: boolean, executing: boolean, instances: Instances, instance: InstanceId | null): boolean {
    if (action.kind.same(actResourceBuild)) return required && ops.resource.get(action).resourceKind.same(kindError);
    if (action.kind.same(actFixedArrayElements) || action.kind.same(actFixedArrayZero) || action.kind.same(actFinFrom)) return required;
    if (action.kind.same(actTypeTest)) {
        return instance !== null || (!types.open(ops.test.get(action).target.pattern) && !types.open(ops.test.get(action).partition.matched));
    }
    if (action.kind.same(actSourceCall) || action.kind.same(actFunctionValue)) {
        const target = action.kind.same(actSourceCall) ? ops.sourceCall.get(action).target : ops.named.get(action);
        return required && legacyFunctionModifier(syntax, syntax.definition(target.declaration.position)) === null;
    }
    if (action.kind.same(actClosure) || action.kind.same(actMoveClosure) || action.kind.same(actValueCall)
        || action.kind.same(actMethodCall) || action.kind.same(actOperatorCall)
        || action.kind.same(actConstruct) || action.kind.same(actFieldRead) || action.kind.same(actFieldCopy)
        || action.kind.same(actIndexRead) || action.kind.same(actIndexCopy)) return required;
    if (executing) {
        if (action.kind.same(actOperatorUpdate) || action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)
            || action.kind.same(actInitializeField) || action.kind.same(actConditionalFieldWrite)
            || action.kind.same(actReplaceField) || action.kind.same(actFieldPlace) || action.kind.same(actIndexPlace)
            || action.kind.same(actReplaceIndex) || action.kind.same(actDiscard) || action.kind.same(actExplicitMove)
            || action.kind.same(actBindLocal) || action.kind.same(actDeclareLocal) || action.kind.same(actInitializeLocal)
            || action.kind.same(actConditionalLocalWrite) || action.kind.same(actReplaceLocal) || action.kind.same(actCompound)
            || action.kind.same(actInitializeParameter) || action.kind.same(actConditionalParameterWrite)
            || action.kind.same(actReplaceParameter) || action.kind.same(actParameterPlace) || action.kind.same(actParameterRead)
            || action.kind.same(actParameterCopy) || action.kind.same(actLocalPlace) || action.kind.same(actLocalRead)
            || action.kind.same(actLocalCopy)) {
            return true;
        }
    }
    if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) return scalarOwner(syntax, types, ops.local.get(action), instances, instance);
    if (action.kind.same(actComptime) || action.kind.same(actStaticRead) || action.kind.same(actConstantRead)
        || action.kind.same(actNumeric) || action.kind.same(actTrue) || action.kind.same(actFalse) || action.kind.same(actString)
        || action.kind.same(actAbsence) || action.kind.same(actGroup) || action.kind.same(actLiteralSign)
        || action.kind.same(actExplicitCopy) || action.kind.same(actCheckOverflow) || action.kind.same(actConditional)
        || action.kind.same(actCoalesce) || action.kind.same(actAndThen) || action.kind.same(actOrElse) || action.kind.same(actNot)
        || action.kind.same(actEqual) || action.kind.same(actNotEqual) || action.kind.same(actConvert)
        || action.kind.same(actArithmetic)) {
        return true;
    }
    return false;
}
