import type { DeclarationId } from "../declarations/declaration.js";
import type { Id } from "../../base/identity/id.js";
import { TextIndex } from "../../base/text/text-index.js";
import { issueLINK09, issueLINK10 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import {
    type owned,
    type borrow,
    is,
    type ImplicitlyCopyable,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { TargetSet } from "../../source/catalog.js";
import type { ModuleKey } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import { Targets } from "../declarations/symbol.js";

// A package selects one exported value. It adds no names to the file scope.
export class SlashSetting implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly exported: string;
    readonly moduleSpan: Span;
    readonly nameSpan: Span;

    constructor(specifier: owned<string>, exported: owned<string>, moduleSpan: Span, nameSpan: Span) {
        this.specifier = specifier;
        this.exported = exported;
        this.moduleSpan = moduleSpan;
        this.nameSpan = nameSpan;
    }
}

export class SlashModule implements ImplicitlyCopyable {
    readonly setting: SlashSetting;
    readonly module: Id<SyntaxFile>;

    constructor(setting: SlashSetting, module: Id<SyntaxFile>) {
        this.setting = setting;
        this.module = module;
    }
}

export class SlashBinding implements ImplicitlyCopyable {
    readonly owner: string;
    readonly declaration: DeclarationId;
    readonly moduleSpan: Span;
    readonly nameSpan: Span;

    constructor(setting: SlashSetting, declaration: DeclarationId) {
        this.owner = setting.moduleSpan.key().instance;
        this.declaration = declaration;
        this.moduleSpan = setting.moduleSpan;
        this.nameSpan = setting.nameSpan;
    }
}

// A module whose exports every file of one package can use without an import. `place` is in the settings of the package.
export class AmbientModule implements ImplicitlyCopyable {
    readonly owner: string;
    readonly specifier: string;
    readonly place: Span;
    readonly module: Id<SyntaxFile>;

    constructor(owner: owned<string>, specifier: owned<string>, place: Span, module: Id<SyntaxFile>) {
        this.owner = owner;
        this.specifier = specifier;
        this.place = place;
        this.module = module;
    }
}

// The ambient modules of all packages, in the order in which they were given.
export class Ambients {
    private rows: List<AmbientModule>;
    private required: List<TargetSet>;
    private offered: List<TargetSet>;
    // The packages with an entry that leads to no module.
    private incomplete: TextIndex;

    constructor() {
        this.rows = createList<AmbientModule>();
        this.required = createList<TargetSet>();
        this.offered = createList<TargetSet>();
        this.incomplete = new TextIndex(0xffff_ffff);
    }

    add(this: mut<Ambients>, row: AmbientModule, offered: TargetSet): void {
        appendRow(this.rows, row);
        appendRow(this.offered, offered.copied());
    }
    miss(this: mut<Ambients>, owner: string): void {
        this.incomplete.intern(owner);
    }
    addFile(this: mut<Ambients>, required: TargetSet): void {
        appendRow(this.required, required.copied());
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: uint32): borrow<AmbientModule, this> {
        return rowAt(this.rows, position);
    }

    // The module for the files of this package. A module does not look into itself.
    among(position: uint32, file: uint32, key: ModuleKey): AmbientModule | null {
        const row = this.at(position);
        return row.owner === key.instance && row.module.position !== file ? row : null;
    }

    // Whether an unknown name can be one of a module that was not found.
    lacks(owner: string): boolean {
        return this.incomplete.lookup(owner) !== null;
    }

    restriction(position: uint32, file: uint32): AmbientRestriction | null {
        const available = rowAt(this.offered, position);
        return available.covers(rowAt(this.required, file))
            ? null
            : new AmbientRestriction(this.at(position), available.listed());
    }

    copied(): Ambients {
        let result = new Ambients();
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            result.add(this.at(position), rowAt(this.offered, position));
        }
        for (let file: uint32 = 0; file < rowCount(this.required); file += 1) {
            result.addFile(rowAt(this.required, file));
        }
        for (let owner: uint32 = 0; owner < this.incomplete.count(); owner += 1) {
            result.miss(this.incomplete.key(owner));
        }
        return move(result);
    }
}

// Two modules have different declarations with the name.
export class AmbientConflict implements ImplicitlyCopyable {
    readonly second: AmbientModule;
    constructor(second: AmbientModule) {
        this.second = second;
    }
}

// The description of the module has left the declaration out.
export class AmbientOmission implements ImplicitlyCopyable {
    readonly reason: string;
    constructor(reason: owned<string>) {
        this.reason = reason;
    }
}

// The address does not cover every target of the importing file.
export class AmbientRestriction implements ImplicitlyCopyable {
    readonly module: AmbientModule;
    readonly targets: string;
    constructor(module: AmbientModule, targets: owned<string>) {
        this.targets = targets;
        this.module = module;
    }
}

// The export, or an entry of the settings, has a finding at another place.
export class AmbientFailure implements ImplicitlyCopyable {}

export type AmbientProblem = AmbientConflict | AmbientOmission | AmbientRestriction | AmbientFailure;
export type AmbientMatch = Targets | AmbientProblem;

// Null if another place has the finding.
export function ambientFinding(match: AmbientMatch, span: Span, name: string): Finding | null {
    if (is<Targets>(match) || is<AmbientFailure>(match)) {
        return null;
    }
    if (is<AmbientConflict>(match)) {
        return Finding.ambiguous(span, name, null, match.second.place);
    }
    if (is<AmbientOmission>(match)) {
        return Finding.unavailable(issueLINK10, span, name, match.reason);
    }
    return Finding.explainedName(issueLINK09, span, match.module.specifier, match.targets, match.module.place);
}
