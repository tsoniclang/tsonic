import { InputIssue } from "../diagnostics/input.js";
import type { Problems } from "../diagnostics/admission.js";
import type { Reports } from "../diagnostics/reports.js";
import { isUint32, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { validLabel } from "../platform/strings.js";
import type { SourceText } from "../platform/text.js";
import { ExternalRules } from "../source/external.js";
import type { ParameterRule } from "../source/parameter.js";
import { type ModuleKey, validFlag } from "../source/project.js";
import { OperationEffects } from "../source/provider-effects.js";
import type { ContractOperation, ModuleContract } from "./input-data.js";

function validOperation(operation: ContractOperation, source: SourceText): boolean {
    return isUint32(operation.start) && operation.start < source.length && validFlag(operation.mayFail)
        && validFlag(operation.independent) && validFlag(operation.reentrant)
        && (operation.obligation === null || validLabel(operation.obligation));
}

function effects(operation: ContractOperation, parameters: List<ParameterRule>): OperationEffects {
    let unsafe = false;
    for (let position: uint32 = 0; position < rowCount(parameters); position += 1) {
        if (rowAt(parameters, position).unsafe()) unsafe = true;
    }
    return new OperationEffects(operation.mayFail, operation.independent, operation.reentrant, operation.obligation, unsafe);
}

function admitParameters(operation: ContractOperation, key: ModuleKey, problems: mut<Problems>,
    reports: mut<Reports>): List<ParameterRule> | null {
    const count = rowCount(operation.parameters);
    if (!problems.admitRows(count, reports)) return null;
    let result = createList<ParameterRule>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const parameter = rowAt(operation.parameters, position);
        if (parameter === null || !validFlag(parameter.retained)) return problems.invalid(InputIssue.external(key));
        appendRow(result, parameter);
    }
    return move(result);
}

// The offsets rise, so each operation belongs to one declaration.
export function admitContracts(contract: ModuleContract, key: ModuleKey, source: SourceText,
    problems: mut<Problems>, reports: mut<Reports>): List<ExternalRules> | null {
    if (!contract.key.valid() || key.compare(contract.key) !== 0 || !validLabel(contract.revision)
        || source.content() !== contract.text) return problems.invalid(InputIssue.external(key));
    const count = rowCount(contract.operations);
    if (!problems.admitRows(count, reports)) return null;
    let result = createList<ExternalRules>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const operation = rowAt(contract.operations, position);
        if (!validOperation(operation, source) || (position > 0 && rowAt(result, position - 1).start >= operation.start)) {
            return problems.invalid(InputIssue.external(key));
        }
        const parameters = admitParameters(operation, key, problems, reports);
        if (parameters === null) return null;
        const behavior = effects(operation, parameters);
        appendRow(result, new ExternalRules(contract.revision, operation.start, move(parameters), behavior));
    }
    return move(result);
}
