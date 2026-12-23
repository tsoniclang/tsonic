import { OrderedPositions } from "../base/order.js";
import type { Problems } from "../diagnostics/admission.js";
import { budgetBytes, budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames,
    budgetEvaluationSteps, budgetInstances, budgetModules, budgetNodes, budgetWork } from "../diagnostics/dimensions.js";
import { InputIssue } from "../diagnostics/input.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { isUint32, move, type mut, type uint32 } from "../platform/core.js";
import { byteWidth, holdBytes } from "../platform/input.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { validLabel } from "../platform/strings.js";
import { decodeSource } from "../platform/utf8.js";
import { AdmittedProject, Catalog, type Route, Selection } from "../source/catalog.js";
import { type AnalysisLimits, type EvaluationLimits, ProjectLimits, type SourceLimits } from "../source/limits.js";
import { type ModuleKey, validFlag } from "../source/project.js";
import { admitContracts } from "./contracts.js";
import type { InputLimits, SourceInput, SourceProject } from "./input-data.js";

function invalidSource(limits: SourceLimits): InputIssue | null {
    if (!isUint32(limits.modules)) return InputIssue.limit(budgetModules);
    if (!isUint32(limits.bytes)) return InputIssue.limit(budgetBytes);
    if (!isUint32(limits.nodes)) return InputIssue.limit(budgetNodes);
    return isUint32(limits.diagnostics) ? null : InputIssue.limit(budgetDiagnostics);
}

function invalidAnalysis(limits: AnalysisLimits): InputIssue | null {
    if (!isUint32(limits.depth)) return InputIssue.limit(budgetDepth);
    if (!isUint32(limits.work)) return InputIssue.limit(budgetWork);
    return isUint32(limits.instances) ? null : InputIssue.limit(budgetInstances);
}

function invalidEvaluation(limits: EvaluationLimits): InputIssue | null {
    if (!isUint32(limits.steps)) return InputIssue.limit(budgetEvaluationSteps);
    if (!isUint32(limits.frames)) return InputIssue.limit(budgetEvaluationFrames);
    return isUint32(limits.bytes) ? null : InputIssue.limit(budgetEvaluationBytes);
}

function checkedLimits(limits: InputLimits, problems: mut<Problems>): ProjectLimits | null {
    const source = limits.source;
    const analysis = limits.analysis;
    const evaluation = limits.evaluation;
    if (source === null || analysis === null) return problems.invalid(InputIssue.envelope("limits"));
    const first = invalidSource(source) ?? invalidAnalysis(analysis);
    if (first !== null) return problems.invalid(move(first));
    if (evaluation === null) return problems.invalid(InputIssue.envelope("evaluation"));
    const second = invalidEvaluation(evaluation);
    if (second !== null) return problems.invalid(move(second));
    return new ProjectLimits(source, analysis, evaluation);
}

function readRoots(project: SourceProject, problems: mut<Problems>): List<ModuleKey> | null {
    let result = createList<ModuleKey>();
    for (let position: uint32 = 0; position < rowCount(project.roots); position += 1) {
        const key = rowAt(project.roots, position);
        if (!key.valid()) return problems.invalid(InputIssue.envelope("root"));
        appendRow(result, key);
    }
    return move(result);
}

function readMappings(mappings: List<Route>, problems: mut<Problems>): List<Route> | null {
    const count = rowCount(mappings);
    if (!problems.admitRows(count)) return null;
    let result = createList<Route>();
    for (let position: uint32 = 0; position < count; position += 1) {
        const route = rowAt(mappings, position);
        if (!validLabel(route.owner) || !validLabel(route.specifier) || !route.destination.valid()) {
            return problems.invalid(InputIssue.mapping(null));
        }
        appendRow(result, route);
    }
    return move(result);
}

// An invalid key anywhere is reported before an invalid path, and so on.
function invalidRow(inputs: List<SourceInput>): InputIssue | null {
    const count = rowCount(inputs);
    for (let position: uint32 = 0; position < count; position += 1) {
        if (!rowAt(inputs, position).key.valid()) return InputIssue.row("key");
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (!validLabel(rowAt(inputs, position).paths.logical)) return InputIssue.row("logicalPath");
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (!validLabel(rowAt(inputs, position).paths.diagnostic)) return InputIssue.row("diagnosticPath");
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        if (holdBytes(rowAt(inputs, position).bytes) === null) return InputIssue.row("utf8");
    }
    return null;
}

function decode(catalog: mut<Catalog>, input: SourceInput, problems: mut<Problems>): boolean {
    const key = input.key;
    const remaining = problems.remainingBytes();
    const size = problems.admitBytes(key, byteWidth(input.bytes));
    if (size === null) return false;
    const decoded = decodeSource(input.bytes, remaining);
    if (!isLeft(decoded)) {
        if (rightValue(decoded)) problems.capacity(key, size);
        else problems.invalid(InputIssue.encoding(key, input.paths.diagnostic));
        return false;
    }
    const text = leftValue(decoded);
    if (input.contract === null) {
        catalog.add(key, input.paths, text, null);
        return true;
    }
    const rules = admitContracts(input.contract, key, text, problems);
    if (rules === null) return false;
    catalog.add(key, input.paths, text, move(rules));
    return true;
}

// The modules in the order of their keys.
function readCatalog(inputs: List<SourceInput>, problems: mut<Problems>): Catalog | null {
    const invalid = invalidRow(inputs);
    if (invalid !== null) return problems.invalid(move(invalid));
    const count = rowCount(inputs);
    const order = new OrderedPositions(count, (left, right) => rowAt(inputs, left).key.compare(rowAt(inputs, right).key));
    for (let position: uint32 = 1; position < count; position += 1) {
        const key = rowAt(inputs, order.at(position)).key;
        if (rowAt(inputs, order.at(position - 1)).key.compare(key) === 0) return problems.invalid(InputIssue.duplicate(key));
    }
    let catalog = new Catalog();
    for (let position: uint32 = 0; position < count; position += 1) {
        if (!decode(catalog, rowAt(inputs, order.at(position)), problems)) return null;
    }
    return move(catalog);
}

// The keys of several roots are read only after the number of modules was admitted, because it bounds them.
export function admit(project: SourceProject, problems: mut<Problems>): AdmittedProject | null {
    if (problems.stopped()) return null;
    const size = rowCount(project.roots);
    if (!validFlag(project.application) || size === 0 || (project.application && size !== 1)
        || (size === 1 && !rowAt(project.roots, 0).valid())) {
        return problems.invalid(InputIssue.envelope("root"));
    }
    if (!validFlag(project.prelude)) return problems.invalid(InputIssue.envelope("prelude"));
    const limits = checkedLimits(project.limits, problems);
    if (limits === null) return null;
    const count = rowCount(project.inputs);
    if (!problems.admitModules(limits, count)) return null;
    if (size > 1 && size > count) return problems.invalid(InputIssue.envelope("root"));
    const roots = readRoots(project, problems);
    if (roots === null) return null;
    const routes = readMappings(project.mappings, problems);
    if (routes === null) return null;
    const catalog = readCatalog(project.inputs, problems);
    if (catalog === null) return null;
    const selection = new Selection(project.application, project.prelude, move(roots));
    return new AdmittedProject(move(selection), limits, move(catalog), move(routes));
}
