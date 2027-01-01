import { Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { InputBytes } from "../platform/input.js";
import { appendRow, createList, editRow, rowCount, type List } from "../platform/list.js";
import { Route } from "../source/catalog.js";
import type { AnalysisLimits, EvaluationLimits, SourceLimits } from "../source/limits.js";
import type { ItemForm, NativeBinding } from "../source/items.js";
import type { NativeSlots, Statement } from "../source/facts.js";
import { type DriverInput, type ModuleKey, SourcePaths } from "../source/project.js";

// What the caller wrote. Nothing here has been checked.

// A declaration of a described module, the head of a type, a member of the type before it, or with an empty text the name
// of a declaration in a file.
export class ItemInput {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly form: ItemForm;

    constructor(id: owned<string>, name: owned<string>, native: owned<string>, text: owned<string>, form: ItemForm) {
        this.id = id;
        this.name = name;
        this.native = native;
        this.text = text;
        this.form = form;
    }
}

// A described module can import a type by declaration id or source export, or re-export a declaration by id.
export class ReferenceInput {
    readonly name: string;
    readonly id: string;
    readonly exported: boolean;
    readonly from: ModuleKey | null;

    private constructor(name: owned<string>, id: owned<string>, exported: boolean, from: ModuleKey | null) {
        this.name = name;
        this.id = id;
        this.exported = exported;
        this.from = from;
    }

    static declaration(name: string, id: string, exported: boolean): ReferenceInput {
        return new ReferenceInput(name, id, exported, null);
    }

    static source(name: string, from: ModuleKey, exported: string): ReferenceInput {
        return new ReferenceInput(name, exported, false, from);
    }
}

export class OmissionInput {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly count: uint32 | null;
    readonly reason: string;

    constructor(
        id: owned<string>,
        owner: owned<string | null>,
        name: owned<string>,
        count: uint32 | null,
        reason: owned<string>,
    ) {
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.count = count;
        this.reason = reason;
    }
}

// What is known of one input of something left out: a type in the language, or one kind.
export class OmittedRow {
    readonly id: string;
    readonly position: uint32;
    readonly text: string;
    readonly typed: boolean;

    constructor(id: owned<string>, position: uint32, text: owned<string>, typed: boolean) {
        this.id = id;
        this.position = position;
        this.text = text;
        this.typed = typed;
    }
}

export class StatementInput {
    readonly id: string;
    readonly name: string;
    // Null if the caller has named something that is not known.
    readonly row: Statement | null;

    constructor(id: owned<string>, name: owned<string>, row: Statement | null) {
        this.id = id;
        this.name = name;
        this.row = row;
    }
}

// Declarations of a module supplied by a target reader.
export class DescribedInput {
    readonly key: ModuleKey;
    readonly native: string;
    readonly content: string;
    items: List<ItemInput>;
    bindings: List<NativeBinding>;
    references: List<ReferenceInput>;
    omissions: List<OmissionInput>;

    constructor(key: ModuleKey, native: owned<string>, content: owned<string>) {
        this.key = key;
        this.native = native;
        this.content = content;
        this.items = createList<ItemInput>();
        this.bindings = createList<NativeBinding>();
        this.references = createList<ReferenceInput>();
        this.omissions = createList<OmissionInput>();
    }
}

export class SourceInput {
    shared: boolean;
    readonly key: ModuleKey;
    paths: SourcePaths;
    readonly bytes: InputBytes;
    // The file for all targets of a module that has one for this target.
    readonly form: boolean;

    constructor(key: ModuleKey, bytes: owned<InputBytes>, form: boolean) {
        this.shared = false;
        this.form = form;
        this.key = key;
        this.paths = new SourcePaths(key.module, key.module, key.module);
        this.bytes = move(bytes);
    }
}

export class SettingsSpan implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        this.start = start;
        this.end = end;
    }
}

export class SlashInput implements ImplicitlyCopyable {
    readonly settings: ModuleKey;
    readonly specifier: string;
    readonly exported: string;
    readonly moduleSpan: SettingsSpan;
    readonly nameSpan: SettingsSpan;

    constructor(
        settings: ModuleKey,
        specifier: owned<string>,
        exported: owned<string>,
        moduleSpan: SettingsSpan,
        nameSpan: SettingsSpan,
    ) {
        this.settings = settings;
        this.specifier = specifier;
        this.exported = exported;
        this.moduleSpan = moduleSpan;
        this.nameSpan = nameSpan;
    }
}

// One entry of the ambient modules of a package. The place is in its settings.
export class AmbientInput {
    readonly settings: ModuleKey;
    readonly specifier: string | null;
    readonly start: uint32;
    readonly end: uint32;

    constructor(settings: ModuleKey, specifier: owned<string | null>, start: uint32, end: uint32) {
        this.settings = settings;
        this.specifier = specifier;
        this.start = start;
        this.end = end;
    }
}

export class InputLimits {
    source: SourceLimits | null;
    analysis: AnalysisLimits | null;
    evaluation: EvaluationLimits | null;

    constructor() {
        this.source = null;
        this.analysis = null;
        this.evaluation = null;
    }
}

function lastRow<Row>(rows: mut<List<Row>>): mut<Row, rows> {
    const count = rowCount(rows);
    if (count === 0) {
        throw new Error("Cannot select the last row of an empty list");
    }
    return editRow(rows, count - 1);
}

// Null denotes a file's required target. Otherwise the key names a path or library address it can serve.
export class TargetInput implements ImplicitlyCopyable {
    readonly key: ModuleKey;
    readonly library: boolean | null;
    readonly target: string;
    constructor(key: ModuleKey, library: boolean | null, target: owned<string>) {
        this.key = key;
        this.library = library;
        this.target = target;
    }
}

export class Refusal {
    readonly owner: string;
    readonly text: string;
    readonly library: boolean;
    readonly reason: string | null;
    // Whether more than one library has the name.
    readonly several: boolean;

    constructor(
        owner: owned<string>,
        text: owned<string>,
        library: boolean,
        reason: owned<string | null>,
        several: boolean,
    ) {
        this.owner = owner;
        this.text = text;
        this.library = library;
        this.reason = reason;
        this.several = several;
    }
}

export class ProjectInput {
    slots: NativeSlots | null;
    ending: string | null;
    readonly application: boolean;
    limits: InputLimits;
    inputs: List<SourceInput>;
    roots: List<ModuleKey>;
    includes: List<ModuleKey>;
    drivers: List<DriverInput>;
    mappings: List<Route>;
    targets: List<TargetInput>;
    refusals: List<Refusal>;
    ambients: List<AmbientInput>;
    slashes: List<SlashInput>;
    descriptions: List<DescribedInput>;
    statements: List<StatementInput>;
    omitted: List<OmittedRow>;
    // The first mapping made after native descriptions began.
    firstDescription: uint32 | null;
    // Modules before this position were read already. Then roots and limits are fixed.
    private settled: uint32;
    private begun: boolean;
    // The first thing that was changed after its time.
    late: string | null;

    constructor(application: boolean) {
        this.slots = null;
        this.ending = null;
        this.application = application;
        this.limits = new InputLimits();
        this.inputs = createList<SourceInput>();
        this.roots = createList<ModuleKey>();
        this.includes = createList<ModuleKey>();
        this.drivers = createList<DriverInput>();
        this.mappings = createList<Route>();
        this.targets = createList<TargetInput>();
        this.refusals = createList<Refusal>();
        this.ambients = createList<AmbientInput>();
        this.slashes = createList<SlashInput>();
        this.descriptions = createList<DescribedInput>();
        this.statements = createList<StatementInput>();
        this.omitted = createList<OmittedRow>();
        this.firstDescription = null;
        this.settled = 0;
        this.begun = false;
        this.late = null;
    }

    nativeSlots(this: mut<ProjectInput>, slots: NativeSlots | null): void {
        this.fixed("native slots");
        this.slots = slots;
    }

    nativeEnding(this: mut<ProjectInput>, extension: string): void {
        this.fixed("native ending");
        this.ending = this.ending === null ? extension : "";
    }

    // True for the first time.
    settle(this: mut<ProjectInput>): boolean {
        const first = !this.begun;
        this.settled = rowCount(this.inputs);
        this.begun = true;
        return first;
    }

    private fixed(this: mut<ProjectInput>, field: string): void {
        if (this.begun && this.late === null) {
            this.late = field;
        }
    }

    // A question or a source after the first description.
    source(this: mut<ProjectInput>, field: string): void {
        if (this.firstDescription !== null && this.late === null) {
            this.late = field;
        }
    }

    module(this: mut<ProjectInput>, key: ModuleKey, bytes: owned<InputBytes>, form: boolean): void {
        this.source(form ? "form" : "module");
        appendRow(this.inputs, new SourceInput(key, move(bytes), form));
    }

    root(this: mut<ProjectInput>, key: ModuleKey): void {
        this.fixed("root");
        this.source("root");
        appendRow(this.roots, key);
    }

    include(this: mut<ProjectInput>, key: ModuleKey): void {
        this.source("include");
        appendRow(this.includes, key);
    }

    driver(this: mut<ProjectInput>, input: DriverInput): void {
        this.fixed("driver");
        this.source("driver");
        appendRow(this.drivers, input);
    }

    limit(this: mut<ProjectInput>): mut<InputLimits, this> {
        this.fixed("limits");
        return this.limits;
    }

    mapping(this: mut<ProjectInput>, route: Route): void {
        appendRow(this.mappings, route);
    }
    target(this: mut<ProjectInput>, row: TargetInput): void {
        this.source("target");
        appendRow(this.targets, row);
    }

    slash(this: mut<ProjectInput>, row: SlashInput): void {
        this.source("slash");
        appendRow(this.slashes, row);
    }

    ambient(this: mut<ProjectInput>, row: owned<AmbientInput>): void {
        this.source("ambient");
        appendRow(this.ambients, move(row));
    }

    refuse(this: mut<ProjectInput>, refusal: owned<Refusal>): void {
        if (!refusal.library) {
            this.source("path");
        }
        appendRow(this.refusals, move(refusal));
    }

    // The next functions add to what was added last.
    lastModule(this: mut<ProjectInput>): mut<SourceInput, this> {
        if (rowCount(this.inputs) === this.settled) {
            throw new Error("Nothing was added before");
        }
        return lastRow(this.inputs);
    }

    // From the first description on nothing can be added to the sources.
    describe(this: mut<ProjectInput>, module: owned<DescribedInput>): void {
        if (this.firstDescription === null) {
            this.firstDescription = rowCount(this.mappings);
        }
        appendRow(this.descriptions, move(module));
    }

    lastDescribed(this: mut<ProjectInput>): mut<DescribedInput, this> {
        return lastRow(this.descriptions);
    }
    state(this: mut<ProjectInput>, row: owned<StatementInput>): void {
        appendRow(this.statements, move(row));
    }
    know(this: mut<ProjectInput>, row: owned<OmittedRow>): void {
        appendRow(this.omitted, move(row));
    }
}
