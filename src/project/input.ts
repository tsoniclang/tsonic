import { budgetBytes, budgetDepth, budgetDiagnostics, budgetEvaluationBytes, budgetEvaluationFrames,
    budgetEvaluationSteps, budgetInstances, budgetModules, budgetNodes, budgetWork } from "../model/charges.js";
import { admitContracts } from "./contracts.js";
import { type DescriptorField, InputIssue, type Problems } from "../model/admission.js";
import { ModuleId } from "../model/ids.js";
import { OrderedPositions } from "../model/order.js";
import { EvaluationLimits, ModuleKey, ProjectLimits, UnitSource, validFlag } from "../model/project.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { move, Error, isUint32, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { byteWidth, holdBytes, inputAt, inputCount, inputWindow, observedAt, validInputs, type InputBytes } from "../platform/input.js";
import { appendRow, createList, exchangeRow, rowAt, rowCount, type List } from "../platform/list.js";
import { validLabel } from "../platform/text.js";
import { decodeSource } from "../platform/utf8.js";
import { ModuleMapping, ProjectRoot, SourceInput, SourceProject } from "./input-data.js";

export class AdmittedProject {
    readonly prelude: boolean;
    private readonly application: boolean;
    private readonly roots: List<ModuleKey>;
    private readonly routes: List<ModuleMapping>;
    private readonly bounds: ProjectLimits;
    private rows: List<UnitSource | null>;

    constructor(application: boolean, roots: owned<List<ModuleKey>>, limits: ProjectLimits, units: owned<List<UnitSource | null>>,
        mappings: owned<List<ModuleMapping>>, prelude: boolean) {
        this.prelude = prelude;
        this.application = application;
        this.roots = move(roots);
        this.bounds = limits;
        this.rows = move(units);
        this.routes = move(mappings);
    }

    isApplication(): boolean { return this.application; }
    rootCount(): uint32 { return rowCount(this.roots); }
    rootAt(index: uint32): ModuleKey { return rowAt(this.roots, index); }
    mappingCount(): uint32 { return rowCount(this.routes); }
    mapping(position: owned<uint32>): borrow<ModuleMapping> { return rowAt(this.routes, position); }
    limits(): ProjectLimits { return this.bounds; }
    count(): uint32 { return rowCount(this.rows); }
    keyAt(position: uint32): ModuleKey { return this.sourceAt(position).key(); }
    unit(id: owned<ModuleId>): borrow<UnitSource> { return this.sourceAt(id.index()); }

    private sourceAt(position: owned<uint32>): borrow<UnitSource> {
        const source = rowAt(this.rows, position);
        if (source === null) throw new Error("Source unit already transferred");
        return source;
    }

    takeUnit(this: mut<AdmittedProject>, id: ModuleId): UnitSource {
        const source = exchangeRow<UnitSource | null>(this.rows, id.index(), null);
        if (source === null) throw new Error("Repeated source discovery");
        return move(source);
    }
}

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
    const limits = project.limits();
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
    const sizeOfMappings = inputCount(mappings);
    if (!problems.admitRows(sizeOfMappings)) return null;
    let routes = createList<ModuleMapping>();
    for (let index: uint32 = 0; index < sizeOfMappings; index += 1) {
        const row = inputAt(mappings, index);
        if (row === null || !ModuleMapping.present(row)) return problems.invalid(InputIssue.mapping(null));
        const owner = row.packageInstance();
        const specifier = row.specifier();
        const destination = row.destination();
        if (!validLabel(owner) || !validLabel(specifier) || !ModuleKey.valid(destination)) {
            return problems.invalid(InputIssue.mapping(null));
        }
        appendRow(routes, new ModuleMapping(owner, specifier, destination));
    }
    const inventory = inputWindow(inputs);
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
    const order = new OrderedPositions(count, (left, right) => rowAt(rows, left).key.compare(rowAt(rows, right).key));
    for (let index: uint32 = 1; index < count; index += 1) {
        const previous = rowAt(rows, order.at(index - 1)).key;
        const key = rowAt(rows, order.at(index)).key;
        if (previous.compare(key) === 0) return problems.invalid(InputIssue.duplicate(key));
    }
    let units = createList<UnitSource | null>();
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
        appendRow<UnitSource | null>(units, new UnitSource(new ModuleId(index), key, descriptor.path, descriptor.display, text, move(contracts)));
    }
    return new AdmittedProject(application, move(roots), limits, move(units), move(routes), prelude);
}
