import { appendText, createText, finishText } from "../platform/unicode.js";
import { TextIndex } from "../base/text/text-index.js";
import { IdList } from "../base/identity/list.js";
import { OrderedPositions } from "../base/order/order.js";
import { PairIndex } from "../base/identity/pair-index.js";
import type { Problems } from "../diagnostics/admission.js";
import {
    budgetBytes,
    budgetDepth,
    budgetDiagnostics,
    budgetEvaluationBytes,
    budgetEvaluationFrames,
    budgetEvaluationSteps,
    budgetInstances,
    budgetModules,
    budgetNodes,
    budgetWork,
} from "../diagnostics/dimensions.js";
import { InputIssue } from "../diagnostics/input.js";
import type { Reports } from "../diagnostics/reports.js";
import { Address, ModulePaths } from "../names/modules/paths.js";
import { validEnding, validMapping } from "../names/modules/relative.js";
import { identifierText } from "../syntax/tokens/scan.js";
import { byteLength, SourceText } from "../platform/text.js";
import { isLeft, leftValue, rightValue } from "../platform/choice.js";
import { type borrow, isUint32, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { byteWidth, holdBytes } from "../platform/input.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { validLabel } from "../platform/strings.js";
import { decodeSource } from "../platform/utf8.js";
import { Catalog, type Route } from "../source/catalog.js";
import { Items } from "../source/items.js";
import { type AnalysisLimits, type EvaluationLimits, ProjectLimits, type SourceLimits } from "../source/limits.js";
import {
    type DriverInput,
    DriverSource,
    FormUnit,
    languagePath,
    ModuleKey,
    SourcePaths,
    validFlag,
} from "../source/project.js";
import { admitDescriptions } from "./descriptions.js";
import type {
    AmbientInput,
    InputLimits,
    ProjectInput,
    SettingsSpan,
    SlashInput,
    SourceInput,
    TargetInput,
} from "./input-data.js";

function validSpan(span: SettingsSpan): boolean {
    return isUint32(span.start) && isUint32(span.end) && span.start <= span.end;
}

function invalidSource(limits: SourceLimits): InputIssue | null {
    if (!isUint32(limits.modules)) {
        return InputIssue.limit(budgetModules);
    }
    if (!isUint32(limits.bytes)) {
        return InputIssue.limit(budgetBytes);
    }
    if (!isUint32(limits.nodes)) {
        return InputIssue.limit(budgetNodes);
    }
    return isUint32(limits.diagnostics) ? null : InputIssue.limit(budgetDiagnostics);
}

function invalidAnalysis(limits: AnalysisLimits): InputIssue | null {
    if (!isUint32(limits.depth)) {
        return InputIssue.limit(budgetDepth);
    }
    if (!isUint32(limits.work)) {
        return InputIssue.limit(budgetWork);
    }
    return isUint32(limits.instances) ? null : InputIssue.limit(budgetInstances);
}

function invalidEvaluation(limits: EvaluationLimits): InputIssue | null {
    if (!isUint32(limits.steps)) {
        return InputIssue.limit(budgetEvaluationSteps);
    }
    if (!isUint32(limits.frames)) {
        return InputIssue.limit(budgetEvaluationFrames);
    }
    return isUint32(limits.bytes) ? null : InputIssue.limit(budgetEvaluationBytes);
}

function checkedLimits(limits: InputLimits, problems: mut<Problems>): ProjectLimits | null {
    const source = limits.source;
    const analysis = limits.analysis;
    const evaluation = limits.evaluation;
    if (source === null || analysis === null) {
        return problems.invalid(InputIssue.envelope("limits"));
    }
    const first = invalidSource(source) ?? invalidAnalysis(analysis);
    if (first !== null) {
        return problems.invalid(move(first));
    }
    if (evaluation === null) {
        return problems.invalid(InputIssue.envelope("evaluation"));
    }
    const second = invalidEvaluation(evaluation);
    if (second !== null) {
        return problems.invalid(move(second));
    }
    return new ProjectLimits(source, analysis, evaluation);
}

// What can be known before the first module.
export function admitLimits(input: ProjectInput, problems: mut<Problems>): ProjectLimits | null {
    if (problems.stopped()) {
        return null;
    }
    const size = rowCount(input.roots);
    if (
        !validFlag(input.application) ||
        size === 0 ||
        (input.application && size !== 1) ||
        (size === 1 && !rowAt(input.roots, 0).valid())
    ) {
        return problems.invalid(InputIssue.envelope("root"));
    }
    const limits = checkedLimits(input.limits, problems);
    if (limits !== null) {
        problems.begin(limits);
    }
    return limits;
}

// An invalid key anywhere is reported before an invalid path, and so on.
function invalidRow(inputs: List<SourceInput>, start: uint32): InputIssue | null {
    const count = rowCount(inputs);
    for (let position = start; position < count; position += 1) {
        if (!rowAt(inputs, position).key.valid()) {
            return InputIssue.row("key");
        }
    }
    for (let position = start; position < count; position += 1) {
        if (!validLabel(rowAt(inputs, position).paths.logical)) {
            return InputIssue.row("logicalPath");
        }
    }
    for (let position = start; position < count; position += 1) {
        if (!validLabel(rowAt(inputs, position).paths.physical)) {
            return InputIssue.row("physicalPath");
        }
    }
    for (let position = start; position < count; position += 1) {
        if (!validLabel(rowAt(inputs, position).paths.diagnostic)) {
            return InputIssue.row("diagnosticPath");
        }
    }
    for (let position = start; position < count; position += 1) {
        if (holdBytes(rowAt(inputs, position).bytes) === null) {
            return InputIssue.row("utf8");
        }
    }
    return null;
}

function validRoute(route: Route): boolean {
    return (
        validLabel(route.owner) &&
        validLabel(route.specifier) &&
        !languagePath(route.specifier) &&
        route.destination.valid()
    );
}

function driverText(driver: DriverSource): string {
    let source = createText();
    if (driver.start) {
        appendText(source, "import { ");
        appendText(source, driver.launch);
        appendText(source, ' as drive } from "implementation";\n');
        appendText(source, 'import { main } from "application";\n');
        appendText(source, "export function start(): void { drive(main); }\n");
    }
    appendText(
        source,
        'import { move, once, owned } from "lang:ownership";\nimport { Send } from "lang:capabilities";\n',
    );
    appendText(source, "type Job = once<() => void> & Send;\n");
    appendText(source, "export function plain(job: owned<Job>): Job { return move(job); }\n");
    const worker = driver.worker;
    if (worker !== null) {
        appendText(source, "import { ");
        appendText(source, worker);
        appendText(source, ' as work } from "implementation";\n');
        appendText(source, "export function scoped(job: owned<() => void>): void { work(move(job)); }\n");
        appendText(
            source,
            "export function fresh(job: owned<Job>): Job { return move((): void => { work(move(job)); }); }\n",
        );
    }
    return finishText(source);
}

// The rows of the caller that were read, and what they say. One call of `admit` is one round. It reads every row that
// was added since the round before.
export class Admitted {
    catalog: Catalog;
    paths: ModulePaths;
    roots: IdList<ModuleKey>;
    included: IdList<ModuleKey>;
    wrappers: DriverSource | null;
    // What a target has described, after the last round.
    private items: List<Items>;
    described: IdList<ModuleKey>;
    slashes: uint32;
    // Roots and mappings that were read, to refuse a second one.
    private chosen: PairIndex;
    private routes: PairIndex;
    private round: uint32;
    private modules: uint32;
    private includes: uint32;
    private mappings: uint32;
    private targets: uint32;
    private refusals: uint32;
    private ambients: uint32;
    private settings: TextIndex;
    private lists: PairIndex;

    constructor() {
        this.catalog = new Catalog();
        this.paths = new ModulePaths();
        this.roots = new IdList<ModuleKey>();
        this.included = new IdList<ModuleKey>();
        this.wrappers = null;
        this.items = createList<Items>();
        this.described = new IdList<ModuleKey>();
        this.slashes = 0;
        this.chosen = new PairIndex();
        this.routes = new PairIndex();
        this.round = 0;
        this.modules = 0;
        this.includes = 0;
        this.mappings = 0;
        this.targets = 0;
        this.refusals = 0;
        this.ambients = 0;
        this.settings = new TextIndex(0xffff_ffff);
        this.lists = new PairIndex();
    }

    // The keys of several roots are read only after the number of modules was admitted, because it bounds them.
    // `last`: the check follows.
    admit(
        this: mut<Admitted>,
        input: ProjectInput,
        last: boolean,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean {
        if (problems.stopped()) {
            return false;
        }
        const late = input.late;
        if (late !== null) {
            return this.refused(InputIssue.late(late, null), problems);
        }
        const first = this.round === 0;
        if (first && input.ending !== null) {
            if (!validEnding(input.ending)) {
                return this.refused(InputIssue.row("native ending"), problems);
            }
            this.paths.ending = input.ending;
        }
        this.round += 1;
        const count = rowCount(input.inputs) - this.modules;
        const roots = rowCount(input.roots);
        if (!problems.admitModules(count)) {
            return false;
        }
        if (first && roots > 1) {
            if (roots > count) {
                return this.refused(InputIssue.envelope("root"), problems);
            }
            for (let position: uint32 = 0; position < roots; position += 1) {
                if (!rowAt(input.roots, position).valid()) {
                    return this.refused(InputIssue.envelope("root"), problems);
                }
            }
        }
        const rows = rowCount(input.mappings);
        if (!problems.admitRows(rows - this.mappings, reports)) {
            return false;
        }
        for (let position = this.mappings; position < rows; position += 1) {
            if (!validRoute(rowAt(input.mappings, position))) {
                return this.refused(InputIssue.mapping(null), problems);
            }
        }
        // The catalog still contains only the packages from previous rounds.
        const settings = rowCount(input.slashes);
        if (!problems.admitRows(settings - this.slashes, reports)) {
            return false;
        }
        for (let i = this.slashes; i < settings; i += 1) {
            if (this.catalog.hasPackage(rowAt(input.slashes, i).settings.instance)) {
                return this.refused(InputIssue.late("slash", null), problems);
            }
        }
        if (!this.readModules(input.inputs, problems)) {
            return false;
        }
        if (first && !this.selectRoots(input.roots, true, problems)) {
            return false;
        }
        const includes = rowCount(input.includes);
        if (
            !problems.admitRows(includes - this.includes, reports) ||
            !this.selectRoots(input.includes, false, problems)
        ) {
            return false;
        }
        this.includes = includes;
        // The description of a target is read once, and a mapping can lead to one of its modules.
        if (last) {
            appendRow(this.items, admitDescriptions(input, this.catalog, this.described, problems, reports));
        }
        if (problems.stopped()) {
            return false;
        }
        if ((first || last) && !this.selectDrivers(input.drivers, last, problems)) {
            return false;
        }
        if (last && !this.driverSource(input, problems)) {
            return false;
        }
        return (
            this.readMappings(input, problems) &&
            this.readTargets(input.targets, problems, reports) &&
            this.readRefusals(input, problems, reports) &&
            this.readAmbients(input.ambients, last, problems, reports) &&
            this.readSlashes(input.slashes, last, problems)
        );
    }

    // Only once, for the check.
    take(this: mut<Admitted>): Items {
        return popRow(this.items);
    }

    private refused(issue: owned<InputIssue>, problems: mut<Problems>): boolean {
        problems.invalid(move(issue));
        return false;
    }

    // The modules of a round in the order of their keys.
    private readModules(this: mut<Admitted>, inputs: List<SourceInput>, problems: mut<Problems>): boolean {
        const start = this.modules;
        const invalid = invalidRow(inputs, start);
        if (invalid !== null) {
            return this.refused(move(invalid), problems);
        }
        const count = rowCount(inputs) - start;
        const order = new OrderedPositions(count, (left, right) =>
            rowAt(inputs, start + left).key.compare(rowAt(inputs, start + right).key),
        );
        for (let position: uint32 = 0; position < count; position += 1) {
            const key = rowAt(inputs, start + order.at(position)).key;
            if (
                this.catalog.find(key) !== null ||
                (position > 0 && rowAt(inputs, start + order.at(position - 1)).key.compare(key) === 0)
            ) {
                return this.refused(InputIssue.duplicate(key), problems);
            }
        }
        // A file for all targets finds its module by the path, so all modules come before it.
        for (let position: uint32 = 0; position < count * 2; position += 1) {
            const row = rowAt(inputs, start + order.at(position % count));
            if (row.form === position >= count && !this.decode(row, problems)) {
                return false;
            }
        }
        this.modules = start + count;
        return true;
    }

    private decode(this: mut<Admitted>, input: SourceInput, problems: mut<Problems>): boolean {
        const key = input.key;
        const remaining = problems.remainingBytes();
        const size = problems.admitBytes(key, byteWidth(input.bytes));
        if (size === null) {
            return false;
        }
        const decoded = decodeSource(input.bytes, remaining);
        if (!isLeft(decoded)) {
            if (rightValue(decoded)) {
                problems.capacity(key, size);
            } else {
                problems.invalid(InputIssue.encoding(key, input.paths.diagnostic));
            }
            return false;
        }
        const address = this.paths.address(new Address(key.instance, input.paths.logical, false));
        if (input.form) {
            const module = this.paths.destination(address);
            if (module === null || this.catalog.form(module) !== null) {
                return this.refused(InputIssue.description(key, null, "form"), problems);
            }
            this.catalog.add(key, input.paths, leftValue(decoded), new FormUnit(module), input.shared);
            return true;
        }
        const id = this.catalog.add(key, input.paths, leftValue(decoded), null, input.shared);
        return this.paths.connect(address, id, this.round) || this.refused(InputIssue.late("answer", key), problems);
    }

    private selectRoots(
        this: mut<Admitted>,
        keys: List<ModuleKey>,
        entries: boolean,
        problems: mut<Problems>,
    ): boolean {
        for (let position: uint32 = entries ? 0 : this.includes; position < rowCount(keys); position += 1) {
            const key = rowAt(keys, position);
            if (!entries && !key.valid()) {
                return this.refused(InputIssue.row("include"), problems);
            }
            const id = this.catalog.module(key);
            if (id === null) {
                return this.refused(InputIssue.missing(key), problems);
            }
            if (this.chosen.insert(id.position, 0, position) !== null) {
                if (entries) {
                    return this.refused(InputIssue.repeatedRoot(key), problems);
                }
                continue;
            }
            if (entries) {
                this.roots.append(id);
            } else {
                this.included.append(id);
            }
        }
        return true;
    }

    private selectDrivers(
        this: mut<Admitted>,
        inputs: List<DriverInput>,
        last: boolean,
        problems: mut<Problems>,
    ): boolean {
        if (rowCount(inputs) > 8) {
            return this.refused(InputIssue.row("driver"), problems);
        }
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            const input = rowAt(inputs, i);
            const slot: borrow<string> = input.slot;
            if (
                slot !== "launch" &&
                slot !== "worker" &&
                slot !== "install" &&
                slot !== "frame" &&
                slot !== "report" &&
                slot !== "executor" &&
                slot !== "host" &&
                slot !== "claim"
            ) {
                return this.refused(InputIssue.row("driver"), problems);
            }
            if (!input.key.valid() || !identifierText(new SourceText(input.exported, 0))) {
                return this.refused(InputIssue.row("driver"), problems);
            }
            for (let prior: uint32 = 0; prior < i; prior += 1) {
                if (rowAt(inputs, prior).slot === slot) {
                    return this.refused(InputIssue.row("driver"), problems);
                }
            }
            const id = this.catalog.module(input.key);
            // Described exports enter the catalog in the last round.
            if (id === null && !last && slot !== "launch") {
                continue;
            }
            if (id === null) {
                return this.refused(InputIssue.missing(input.key), problems);
            }
            if (this.chosen.insert(id.position, 0, i) === null) {
                this.included.append(id);
            }
        }
        return true;
    }

    // A project module has a nonempty name. Only the two imports
    // below can use this private package and neither points back into it.
    private driverSource(this: mut<Admitted>, input: ProjectInput, problems: mut<Problems>): boolean {
        let launchInput: DriverInput | null = null;
        let worker: DriverInput | null = null;
        let executor: DriverInput | null = null;
        for (let i: uint32 = 0; i < rowCount(input.drivers); i += 1) {
            const row = rowAt(input.drivers, i);
            if (row.slot === "launch") {
                launchInput = row;
            }
            if (row.slot === "worker") {
                worker = row;
            }
            if (row.slot === "executor") {
                executor = row;
            }
        }
        if (worker !== null && (launchInput === null || worker.key.compare(launchInput.key) !== 0)) {
            return this.refused(InputIssue.description(worker.key, null, "driver"), problems);
        }
        if (launchInput === null) {
            if (executor === null) {
                return true;
            }
            return this.refused(InputIssue.description(executor.key, null, "driver"), problems);
        }
        const registration = launchInput.key;
        const name: borrow<string> = launchInput.exported;
        let owner = "driver";
        while (this.catalog.hasPackage(owner)) {
            let pieces = createText();
            appendText(pieces, owner);
            appendText(pieces, "_");
            owner = finishText(pieces);
        }
        const key = new ModuleKey(owner, "", 0);
        const driver = new DriverSource(
            key,
            registration,
            name,
            worker === null ? null : worker.exported,
            input.application,
        );
        const text = driverText(driver);
        const bytes = byteLength(text);
        if (bytes === null) {
            return this.refused(InputIssue.row("driver"), problems);
        }
        const target = this.catalog.module(registration);
        if (target === null) {
            return this.refused(InputIssue.missing(registration), problems);
        }
        const launch = this.paths.address(new Address(owner, "implementation", true));
        if (!this.paths.connect(launch, target, this.round)) {
            return this.refused(InputIssue.row("driver"), problems);
        }
        if (driver.start) {
            const entry = this.paths.address(new Address(owner, "application", true));
            if (!this.paths.connect(entry, this.roots.at(0), this.round)) {
                return this.refused(InputIssue.row("driver"), problems);
            }
        }
        const paths = new SourcePaths("", "", "<generated driver>");
        this.wrappers = driver;
        this.included.append(this.catalog.add(key, paths, new SourceText(text, bytes), null, false));
        return true;
    }

    // Two mappings of one name in one round are two owners, unless they say the same.
    private readMappings(this: mut<Admitted>, input: ProjectInput, problems: mut<Problems>): boolean {
        const routes: borrow<List<Route>> = input.mappings;
        const boundary = input.firstDescription;
        const start = this.mappings;
        const round = this.round;
        for (let position = start; position < rowCount(routes); position += 1) {
            const route = rowAt(routes, position);
            const key = route.destination;
            const destination = this.catalog.module(key);
            if (
                destination === null ||
                !this.catalog.hasPackage(route.owner) ||
                !validMapping(route.specifier, this.paths.ending)
            ) {
                return this.refused(InputIssue.mapping(key), problems);
            }
            // The catalog contains all files before the described modules, even if discovery took a file.
            if (boundary !== null && position >= boundary && destination.position < rowCount(input.inputs)) {
                return this.refused(InputIssue.late("mapping", key), problems);
            }
            const address = this.paths.address(new Address(route.owner, route.specifier, true));
            if (this.routes.insert(address.position, destination.position, position) !== null) {
                return this.refused(InputIssue.mapping(key), problems);
            }
            if (!this.paths.connect(address, destination, round)) {
                return this.refused(InputIssue.late("answer", key), problems);
            }
        }
        this.mappings = rowCount(routes);
        return true;
    }

    private readTargets(
        this: mut<Admitted>,
        rows: List<TargetInput>,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean {
        const count = rowCount(rows);
        if (!problems.admitRows(count - this.targets, reports)) {
            return false;
        }
        for (let position = this.targets; position < count; position += 1) {
            const row = rowAt(rows, position);
            const key = row.key;
            const library = row.library;
            if (!key.valid() || !validLabel(row.target) || !this.catalog.hasPackage(key.instance)) {
                return this.refused(InputIssue.row("target"), problems);
            }
            if (library === null) {
                const id = this.catalog.find(key);
                if (id === null || !this.catalog.use(id, row.target)) {
                    return this.refused(InputIssue.row("target"), problems);
                }
            } else {
                if (!validFlag(library)) {
                    return this.refused(InputIssue.row("target"), problems);
                }
                const address = this.paths.address(new Address(key.instance, key.module, library));
                if (!this.paths.offer(address, row.target)) {
                    return this.refused(InputIssue.row("target"), problems);
                }
            }
        }
        this.targets = count;
        return true;
    }

    // A factory and the first module of its package may arrive in either order.
    private readSlashes(this: mut<Admitted>, rows: List<SlashInput>, last: boolean, problems: mut<Problems>): boolean {
        const count = rowCount(rows);
        for (let position = this.slashes; position < count; position += 1) {
            const row = rowAt(rows, position);
            const owner = this.settings.intern(row.settings.instance);
            if (
                owner === null ||
                !row.settings.valid() ||
                !this.catalog.hasPackage(row.settings.instance) ||
                !validLabel(row.specifier) ||
                !validLabel(row.exported) ||
                !validSpan(row.moduleSpan) ||
                !validSpan(row.nameSpan) ||
                this.lists.insert(owner, 1, position) !== null
            ) {
                return this.refused(InputIssue.row("slash"), problems);
            }
        }
        this.slashes = count;
        for (let position: uint32 = 0; last && position < count; position += 1) {
            const key = rowAt(rows, position).settings;
            if (this.catalog.find(key) !== null) {
                return this.refused(InputIssue.duplicate(key), problems);
            }
        }
        return true;
    }

    private readAmbients(
        this: mut<Admitted>,
        rows: List<AmbientInput>,
        last: boolean,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean {
        const count = rowCount(rows);
        if (!problems.admitRows(count - this.ambients, reports)) {
            return false;
        }
        for (let position = this.ambients; position < count; position += 1) {
            const row = rowAt(rows, position);
            const owner = this.settings.intern(row.settings.instance);
            const text = row.specifier;
            if (
                owner === null ||
                !row.settings.valid() ||
                !this.catalog.hasPackage(row.settings.instance) ||
                (text !== null && !validLabel(text)) ||
                !isUint32(row.start) ||
                !isUint32(row.end) ||
                row.start > row.end
            ) {
                return this.refused(InputIssue.row("ambient"), problems);
            }
            const first = this.lists.lookup(owner, 0);
            if (text === null && first === null) {
                this.lists.insert(owner, 0, position);
            } else if (first === null || text === null || rowAt(rows, first).settings.module !== row.settings.module) {
                return this.refused(InputIssue.row("ambient"), problems);
            }
        }
        this.ambients = count;
        for (let position: uint32 = 0; last && position < count; position += 1) {
            const key = rowAt(rows, position).settings;
            if (this.catalog.find(key) !== null) {
                return this.refused(InputIssue.duplicate(key), problems);
            }
        }
        return true;
    }

    private readRefusals(
        this: mut<Admitted>,
        input: ProjectInput,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean {
        const count = rowCount(input.refusals);
        const round = this.round;
        if (!problems.admitRows(count - this.refusals, reports)) {
            return false;
        }
        for (let position = this.refusals; position < count; position += 1) {
            const refusal = rowAt(input.refusals, position);
            const reason = refusal.reason;
            if (!validLabel(refusal.owner) || !validLabel(refusal.text) || (reason !== null && !validLabel(reason))) {
                return this.refused(InputIssue.row("answer"), problems);
            }
            const address = this.paths.address(new Address(refusal.owner, refusal.text, refusal.library));
            if (!this.paths.refuse(address, reason, refusal.several, round)) {
                return this.refused(InputIssue.late("answer", null), problems);
            }
        }
        this.refusals = count;
        return true;
    }
}
