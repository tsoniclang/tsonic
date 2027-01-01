/** [lld]
 * Data and work: Guarded source, root, mapping and project records at the host boundary
 * Fix the public roots at the first question. Accept private includes as source rows until the first description.
 * Excludes: trusting unvalidated fields
 */

import { design } from "../design.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import type { InputBytes } from "../platform/input.js";
import { type List } from "../platform/list.js";
import { Route } from "../source/catalog.js";
import type { AnalysisLimits, EvaluationLimits, SourceLimits } from "../source/limits.js";
import type { ItemForm, NativeBinding } from "../source/items.js";
import type { NativeSlots, Statement } from "../source/facts.js";
import { type DriverInput, type ModuleKey, SourcePaths } from "../source/project.js";

export class ItemInput {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly form: ItemForm;

    constructor(id: owned<string>, name: owned<string>, native: owned<string>, text: owned<string>, form: ItemForm) {
        design();
    }
}

export class ReferenceInput {
    readonly name: string;
    readonly id: string;
    readonly exported: boolean;
    readonly from: ModuleKey | null;

    private constructor(name: owned<string>, id: owned<string>, exported: boolean, from: ModuleKey | null) {
        design();
    }

    static declaration(name: string, id: string, exported: boolean): ReferenceInput {
        design();
    }

    static source(name: string, from: ModuleKey, exported: string): ReferenceInput {
        design();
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
        design();
    }
}

export class OmittedRow {
    readonly id: string;
    readonly position: uint32;
    readonly text: string;
    readonly typed: boolean;

    constructor(id: owned<string>, position: uint32, text: owned<string>, typed: boolean) {
        design();
    }
}

export class StatementInput {
    readonly id: string;
    readonly name: string;
    readonly row: Statement | null;

    constructor(id: owned<string>, name: owned<string>, row: Statement | null) {
        design();
    }
}

export class DescribedInput {
    readonly key: ModuleKey;
    readonly native: string;
    readonly content: string;
    items: List<ItemInput>;
    bindings: List<NativeBinding>;
    references: List<ReferenceInput>;
    omissions: List<OmissionInput>;

    constructor(key: ModuleKey, native: owned<string>, content: owned<string>) {
        design();
    }
}

export class SourceInput {
    shared: boolean;
    readonly key: ModuleKey;
    paths: SourcePaths;
    readonly bytes: InputBytes;
    readonly form: boolean;

    constructor(key: ModuleKey, bytes: owned<InputBytes>, form: boolean) {
        design();
    }
}

export class SettingsSpan implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;

    constructor(start: uint32, end: uint32) {
        design();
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
        design();
    }
}

export class AmbientInput {
    readonly settings: ModuleKey;
    readonly specifier: string | null;
    readonly start: uint32;
    readonly end: uint32;

    constructor(settings: ModuleKey, specifier: owned<string | null>, start: uint32, end: uint32) {
        design();
    }
}

export class InputLimits {
    source: SourceLimits | null;
    analysis: AnalysisLimits | null;
    evaluation: EvaluationLimits | null;

    constructor() {
        design();
    }
}

// Null denotes a file's required target. Otherwise the key names a path or library address it can serve.
export class TargetInput implements ImplicitlyCopyable {
    readonly key: ModuleKey;
    readonly library: boolean | null;
    readonly target: string;
    constructor(key: ModuleKey, library: boolean | null, target: owned<string>) {
        design();
    }
}

export class Refusal {
    readonly owner: string;
    readonly text: string;
    readonly library: boolean;
    readonly reason: string | null;
    readonly several: boolean;

    constructor(
        owner: owned<string>,
        text: owned<string>,
        library: boolean,
        reason: owned<string | null>,
        several: boolean,
    ) {
        design();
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
    firstDescription: uint32 | null;
    late: string | null;

    constructor(application: boolean) {
        design();
    }

    nativeSlots(this: mut<ProjectInput>, slots: NativeSlots | null): void {
        design();
    }

    nativeEnding(this: mut<ProjectInput>, extension: string): void {
        design();
    }

    settle(this: mut<ProjectInput>): boolean {
        design();
    }

    source(this: mut<ProjectInput>, field: string): void {
        design();
    }

    module(this: mut<ProjectInput>, key: ModuleKey, bytes: owned<InputBytes>, form: boolean): void {
        design();
    }

    root(this: mut<ProjectInput>, key: ModuleKey): void {
        design();
    }

    include(this: mut<ProjectInput>, key: ModuleKey): void {
        design();
    }

    driver(this: mut<ProjectInput>, input: DriverInput): void {
        design();
    }

    limit(this: mut<ProjectInput>): mut<InputLimits, this> {
        design();
    }

    mapping(this: mut<ProjectInput>, route: Route): void {
        design();
    }
    target(this: mut<ProjectInput>, row: TargetInput): void {
        design();
    }

    slash(this: mut<ProjectInput>, row: SlashInput): void {
        design();
    }

    ambient(this: mut<ProjectInput>, row: owned<AmbientInput>): void {
        design();
    }

    refuse(this: mut<ProjectInput>, refusal: owned<Refusal>): void {
        design();
    }

    lastModule(this: mut<ProjectInput>): mut<SourceInput, this> {
        design();
    }

    describe(this: mut<ProjectInput>, module: owned<DescribedInput>): void {
        design();
    }

    lastDescribed(this: mut<ProjectInput>): mut<DescribedInput, this> {
        design();
    }
    state(this: mut<ProjectInput>, row: owned<StatementInput>): void {
        design();
    }
    know(this: mut<ProjectInput>, row: owned<OmittedRow>): void {
        design();
    }
}
