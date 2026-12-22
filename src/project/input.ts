import { AdmittedProject, Catalog, Route, Selection } from "../source/catalog.js";
import { budgetBytes, budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames,
    budgetEvaluationSteps, budgetInstances, budgetModules, budgetNodes, budgetWork } from "../diagnostics/dimensions.js";
import { admitContracts } from "./contracts.js";
import { type DescriptorField, InputIssue } from "../diagnostics/input.js";
import { type Problems } from "../diagnostics/admission.js";
import { OrderedPositions } from "../base/order.js";
import { EvaluationLimits, ProjectLimits } from "../source/limits.js";
import { ModuleKey, SourcePaths, validFlag } from "../source/project.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { move, Error, isUint32, type mut, type owned, type uint32 } from "../platform/core.js";
import { byteWidth, holdBytes, inputAt, inputCount, inputWindow, observedAt, validInputs, type InputBytes,
    type InputWindow, type InputList } from "../platform/input.js";
import { appendRow, createList, rowAt, type List } from "../platform/list.js";
import { validLabel } from "../platform/text.js";
import { decodeSource } from "../platform/utf8.js";
import { ModuleMapping, ProjectRoot, SourceInput, SourceProject } from "./input-data.js";

class SourceDescriptor {
    readonly key: ModuleKey;
    readonly path: string;
    readonly display: string;
    readonly bytes: InputBytes;

    constructor(key: ModuleKey, path: string, display: string, bytes: owned<InputBytes>) {
        this.key = key;
        this.path = path;
        this.display = display;
        this.bytes = move(bytes);
    }
}

function checkedLimits(limits: ProjectLimits, problems: mut<Problems>): ProjectLimits | null {
    if (!ProjectLimits.present(limits)) return problems.invalid(InputIssue.envelope("limits"));
    if (!isUint32(limits.modules())) return problems.invalid(InputIssue.limit(budgetModules));
    if (!isUint32(limits.bytes())) return problems.invalid(InputIssue.limit(budgetBytes));
    if (!isUint32(limits.nodes())) return problems.invalid(InputIssue.limit(budgetNodes));
    if (!isUint32(limits.diagnostics())) return problems.invalid(InputIssue.limit(budgetDiagnostics));
    if (!isUint32(limits.depth())) return problems.invalid(InputIssue.limit(budgetDepth));
    if (!isUint32(limits.work())) return problems.invalid(InputIssue.limit(budgetWork));
    if (!isUint32(limits.instances())) return problems.invalid(InputIssue.limit(budgetInstances));
    const evaluation = limits.evaluation();
    if (!EvaluationLimits.present(evaluation)) return problems.invalid(InputIssue.envelope("evaluation"));
    if (!isUint32(evaluation.steps())) return problems.invalid(InputIssue.limit(budgetEvaluationSteps));
    if (!isUint32(evaluation.frames())) return problems.invalid(InputIssue.limit(budgetEvaluationFrames));
    if (!isUint32(evaluation.bytes())) return problems.invalid(InputIssue.limit(budgetEvaluationBytes));
    return limits;
}

function readMappings(mappings: InputList<ModuleMapping>, problems: mut<Problems>): List<Route> | null {
    const sizeOfMappings = inputCount(mappings);
    if (!problems.admitRows(sizeOfMappings)) return null;
    let routes = createList<Route>();
    for (let index: uint32 = 0; index < sizeOfMappings; index += 1) {
        const row = inputAt(mappings, index);
        if (row === null || !ModuleMapping.present(row)) return problems.invalid(InputIssue.mapping(null));
        const owner = row.packageInstance();
        const specifier = row.specifier();
        const destination = row.destination();
        if (!validLabel(owner) || !validLabel(specifier) || !ModuleKey.valid(destination)) {
            return problems.invalid(InputIssue.mapping(null));
        }
        appendRow(routes, new Route(owner, specifier, destination));
    }
    return move(routes);
}

// A malformed row outranks a malformed key anywhere in the input. Keep
// checking the higher priority fields even after finding a lower priority fault.
function descriptors(inventory: InputWindow<SourceInput>, count: uint32,
    problems: mut<Problems>): List<SourceDescriptor> | null {
    let rows = createList<SourceDescriptor>();
    let invalid: DescriptorField | null = null;
    for (let index: uint32 = 0; index < count; index += 1) {
        const input = observedAt(inventory, index);
        if (input === null || !SourceInput.present(input)) return problems.invalid(InputIssue.row("row"));
        if (invalid !== null && invalid === "key") continue;
        const key = input.key();
        if (!ModuleKey.valid(key)) {
            invalid = "key";
            continue;
        }
        if (invalid !== null && invalid === "logicalPath") continue;
        const path = input.logicalPath();
        if (!validLabel(path)) {
            invalid = "logicalPath";
            continue;
        }
        if (invalid !== null && invalid === "diagnosticPath") continue;
        const display = input.diagnosticPath();
        if (!validLabel(display)) {
            invalid = "diagnosticPath";
            continue;
        }
        if (invalid !== null && invalid === "utf8") continue;
        const bytes = holdBytes(input.utf8());
        if (bytes === null) {
            invalid = "utf8";
            continue;
        }
        appendRow(rows, new SourceDescriptor(key, path, display, move(bytes)));
    }
    if (invalid !== null) return problems.invalid(InputIssue.row(invalid));
    return move(rows);
}

function readCatalog(inventory: InputWindow<SourceInput>, count: uint32, problems: mut<Problems>): Catalog | null {
    const rows = descriptors(inventory, count, problems);
    if (rows === null) return null;
    return decodeCatalog(inventory, rows, count, problems);
}

function decodeCatalog(inventory: InputWindow<SourceInput>, rows: List<SourceDescriptor>, count: uint32,
    problems: mut<Problems>): Catalog | null {
    const order = new OrderedPositions(count, (left, right) => rowAt(rows, left).key.compare(rowAt(rows, right).key));
    for (let index: uint32 = 1; index < count; index += 1) {
        const previous = rowAt(rows, order.at(index - 1)).key;
        const key = rowAt(rows, order.at(index)).key;
        if (previous.compare(key) === 0) return problems.invalid(InputIssue.duplicate(key));
    }
    let catalog = new Catalog();
    for (let index: uint32 = 0; index < count; index += 1) {
        const position = order.at(index);
        const descriptor = rowAt(rows, position);
        const key = descriptor.key;
        const remaining = problems.remainingBytes();
        const size = problems.admitBytes(key, byteWidth(descriptor.bytes));
        if (size === null) return null;
        const decoded = decodeSource(descriptor.bytes, remaining);
        if (!isLeft(decoded)) {
            const capacity = rightValue(decoded);
            if (capacity) return problems.capacity(key, size);
            return problems.invalid(InputIssue.encoding(key, descriptor.display));
        }
        const text = leftValue(decoded);
        const input = observedAt(inventory, position);
        if (input === null) throw new Error("Missing admitted source");
        const external = input.external();
        const contracts = external === null ? null : admitContracts(external, key, text, problems);
        if (external !== null && contracts === null) return null;
        const paths = new SourcePaths(descriptor.path, descriptor.display);
        catalog.add(key, paths, text, move(contracts));
    }
    return move(catalog);
}

export function admit(project: SourceProject, problems: mut<Problems>): AdmittedProject | null {
    if (problems.stopped()) return null;
    if (!SourceProject.present(project)) return problems.invalid(InputIssue.envelope("project"));
    const root = project.root();
    if (!ProjectRoot.present(root)) return problems.invalid(InputIssue.envelope("root"));
    const application = root.isApplication();
    if (!validFlag(application)) return problems.invalid(InputIssue.envelope("root"));
    const keys = root.keys();
    if (!validInputs(keys)) return problems.invalid(InputIssue.envelope("root"));
    const size = inputCount(keys);
    if (size === 0 || (application && size !== 1)) return problems.invalid(InputIssue.envelope("root"));
    let roots = createList<ModuleKey>();
    if (size === 1) {
        const key = inputAt(keys, 0);
        if (key === null || !ModuleKey.valid(key)) return problems.invalid(InputIssue.envelope("root"));
        appendRow(roots, key);
    }
    const inputs = project.inputs();
    if (!validInputs(inputs)) return problems.invalid(InputIssue.envelope("inputs"));
    const mappings = project.mappings();
    if (!validInputs(mappings)) return problems.invalid(InputIssue.mapping(null));
    const prelude = project.prelude();
    if (!validFlag(prelude)) return problems.invalid(InputIssue.envelope("prelude"));
    const limits = checkedLimits(project.limits(), problems);
    if (limits === null) return null;
    const count = inputCount(inputs);
    if (!problems.admitModules(limits, count)) return null;
    if (size > 1) {
        if (size > count) return problems.invalid(InputIssue.envelope("root"));
        for (let position: uint32 = 0; position < size; position += 1) {
            const key = inputAt(keys, position);
            if (key === null || !ModuleKey.valid(key)) return problems.invalid(InputIssue.envelope("root"));
            appendRow(roots, key);
        }
    }
    const routes = readMappings(mappings, problems);
    if (routes === null) return null;
    const catalog = readCatalog(inputWindow(inputs), count, problems);
    if (catalog === null) return null;
    const selection = new Selection(application, prelude, move(roots));
    return new AdmittedProject(move(selection), limits, move(catalog), move(routes));
}
