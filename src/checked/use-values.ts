import { is, Error } from "../platform/core.js";
import { type LocalValue } from "../names/symbol.js";
import { legacyFieldType } from "../syntax/legacy.js";
import type { ConversionRule, BranchOutcome, NumericOperator, ReleaseRole } from "../platform/vocabulary.js";
import { scalarConstant } from "../types/value.js";
import { actAndThen, actArithmetic, actArrowParameter, actArrowParameterName, actBindLocal, actBranch,
    actCatchParameter, actCoalesce, actCompound, actComptime, actConditional, actConditionalFieldWrite,
    actConditionalLocalWrite, actConstantRead, actConvert, actDeclareLocal, actExternalCall, actFieldCopy,
    actFieldName, actFieldPlace, actFieldRead, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField,
    actInitializeLocal, actLocalCopy, actLocalName, actLocalPlace, actLocalRead, actMethodCall, actModuleConstant,
    actOperatorCall, actOperatorUpdate, actOrElse, actParameterCopy, actParameterPlace, actParameterRead,
    actPayloadCopy, actPayloadPlace, actPayloadRead, actReplaceField, actReplaceLocal, actSourceCall, actStaticRead,
    actValueCall } from "../check/action-kinds.js";
import { issueCredential } from "../platform/identity.js";
import { resultAccess } from "./type-observations.js";
import type { ResultAccess } from "./observations.js";
import { CheckedConstant } from "./constant.js";
import { convertPreserve, convertIntegerModulo, convertRoundInteger, convertTruncateOrFault, convertRoundFloat } from "../types/domains.js";
import { instanceKey } from "../base/ids.js";
import type { NodeRef, TypeRef } from "./references.js";
import { operatorName, projectedType, requireRelease, type CheckedUseFields } from "./use-fields.js";

export function selectedOperator(view: CheckedUseFields): NumericOperator {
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

export function selectedConstant(view: CheckedUseFields): CheckedConstant {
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

export function selectedConversionRule(view: CheckedUseFields): ConversionRule {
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

export function selectedType(view: CheckedUseFields): TypeRef {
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

export function selectedStorageType(view: CheckedUseFields): TypeRef {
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

export function selectedLocalAccess(view: CheckedUseFields): ResultAccess {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || (!action.kind.same(actLocalName) && !action.kind.same(actCatchParameter) && !action.kind.same(actBindLocal)
            && !action.kind.same(actDeclareLocal) && !action.kind.same(actLocalRead)
            && !action.kind.same(actLocalCopy) && !action.kind.same(actLocalPlace)
            && !action.kind.same(actInitializeLocal) && !action.kind.same(actConditionalLocalWrite)
            && !action.kind.same(actReplaceLocal))) throw new Error("Not a local");
    return resultAccess(view.data.bodies.ops.local.get(action).access);
}

export function selectedLocal(view: CheckedUseFields): NodeRef {
    if (view.role === "StaticArgument") {
        const source = view.data.bindings.inputSource(view.node);
        if (is<LocalValue>(source)) return issueCredential(view.data.refs.node, source.site.position);
    }
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || (!action.kind.same(actArrowParameter) && !action.kind.same(actArrowParameterName)
        && !action.kind.same(actLocalName) && !action.kind.same(actCatchParameter) && !action.kind.same(actDeclareLocal) && !action.kind.same(actBindLocal)
        && !action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy) && !action.kind.same(actLocalPlace)
        && !action.kind.same(actConditionalLocalWrite) && !action.kind.same(actInitializeLocal) && !action.kind.same(actReplaceLocal))) throw new Error("Not a local binding");
    return issueCredential(view.data.refs.node, view.data.bodies.ops.localOf(action).position);
}

export function selectedFieldAccess(view: CheckedUseFields): ResultAccess {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || (!action.kind.same(actFieldName) && !action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy)
            && !action.kind.same(actFieldPlace) && !action.kind.same(actConditionalFieldWrite)
            && !action.kind.same(actInitializeField) && !action.kind.same(actReplaceField))) throw new Error("Not a field selection");
    const field = view.data.bindings.definition(view.data.bodies.ops.fieldOf(action));
    return resultAccess(view.data.headers.loanAccess(view.data.bindings, legacyFieldType(view.data.bindings.syntax(), field)));
}

export function selectedCopiesResult(view: CheckedUseFields): boolean {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || (!action.kind.same(actSourceCall) && !action.kind.same(actExternalCall) && !action.kind.same(actMethodCall)
            && !action.kind.same(actValueCall) && !action.kind.same(actOperatorCall)
            && !action.kind.same(actOperatorUpdate))) throw new Error("Not a result call");
    return view.data.bodies.ops.resultCopyOf(action);
}

export function selectedBranchOutcome(view: CheckedUseFields): BranchOutcome {
    const action = view.data.bodies.actionAt(view.node);
    if (action === null || (!action.kind.same(actBranch) && !action.kind.same(actConditional) && !action.kind.same(actCoalesce)
            && !action.kind.same(actAndThen) && !action.kind.same(actOrElse))) {
        throw new Error("Not a branch");
    }
    const outcome = view.data.bodies.ops.outcomeOf(action);
    if (outcome.first) return outcome.second ? "Either" : "Then";
    return outcome.second ? "Else" : "Neither";
}

export function selectedReleaseRole(view: CheckedUseFields): ReleaseRole {
    const role = requireRelease(view.data, view.owner, view.node).role;
    if (role.binding()) return "Binding";
    if (role.temporary()) return "Temporary";
    if (role.installation()) return "Installation";
    if (role.overwrite()) return "Overwrite";
    throw new Error("Unknown cleanup role");
}
