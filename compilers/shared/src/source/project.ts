import {
    Error,
    type borrow,
    is,
    move,
    type ImplicitlyCopyable,
    type int32,
    type owned,
    type uint32,
} from "../platform/core.js";
import { scalarAt, sliceUnits, startsAt, validLabel } from "../platform/strings.js";
import { type SourceText, unitWidth } from "../platform/text.js";
import type { Id } from "../base/identity/id.js";
import type { IdList } from "../base/identity/list.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { zeros } from "../base/identity/uint32-vector.js";
import { numberedName } from "../base/text/digits.js";
import { TextIndex } from "../base/text/text-index.js";
import { compareScalars } from "../base/text/text-order.js";

export type ModuleId = Id<ModuleKey>;

// The host boundary also admits untyped callers.
export function validFlag(value: boolean): boolean {
    return value === true || value === false;
}

export function languagePath(text: string): boolean {
    return startsAt(text, 0, "lang:");
}

// The names that cannot belong to a library, even when a caller offers a module for one of them.
export function libraryReservation(name: string): string | null {
    if (languagePath(name)) {
        return "The language supplies lang: modules.";
    }
    const reserved = name === "tsonic" || startsAt(name, 0, "tsonic/") || startsAt(name, 0, "tsonic:");
    return reserved ? "Names that begin with tsonic belong to no library." : null;
}

// The leading @ belongs to the scope. The next @ introduces the version
// and optional installation location. Neither is a directory component.
function packagePart(instance: string): string {
    let at: uint32 = 0;
    while (true) {
        const scalar = scalarAt(instance, at);
        if (scalar === null) {
            return instance;
        }
        if (scalar === 64 && at !== 0) {
            return sliceUnits(instance, 0, at) ?? instance;
        }
        at += unitWidth(scalar);
    }
}

export class PackageNames {
    private readonly paths: List<string>;

    constructor(instances: List<string>) {
        const count = rowCount(instances);
        let keys = new TextIndex(count);
        let names = new TextIndex(0xffff_ffff);
        let base = zeros(count);
        let packageOf = zeros(count);
        let copies = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const instance = rowAt(instances, i);
            const before = keys.count();
            const key = keys.intern(instance);
            if (key === null) {
                throw new Error("More package instances than modules");
            }
            packageOf.replace(i, key);
            if (key === before) {
                const root = names.intern(packagePart(instance));
                if (root === null) {
                    throw new Error("Package name table exhausted");
                }
                base.replace(key, root);
                const total = copies.at(root) + 1;
                copies.replace(root, total);
            }
        }
        let next = zeros(names.count());
        let chosen = createList<string>();
        for (let i: uint32 = 0; i < keys.count(); i += 1) {
            const root = base.at(i);
            const stem = names.key(root);
            let name = stem;
            if (copies.at(root) > 1) {
                let suffix = next.at(root);
                while (names.lookup(name) !== null) {
                    suffix += 1;
                    name = numberedName(stem, suffix);
                }
                next.replace(root, suffix);
                if (names.intern(name) === null) {
                    throw new Error("Package name table exhausted");
                }
            }
            appendRow(chosen, name);
        }
        let paths = createList<string>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(paths, rowAt(chosen, packageOf.at(i)));
        }
        this.paths = move(paths);
    }

    at(position: uint32): borrow<string, this> {
        return rowAt(this.paths, position);
    }
}

export class ModuleKey implements ImplicitlyCopyable {
    // The package, or one of several copies of it.
    readonly instance: string;
    readonly module: string;
    // The number of a text of `code` that belongs to this module, from one on. Zero for the module itself.
    private readonly number: uint32;

    constructor(instance: owned<string>, module: owned<string>, number: uint32) {
        this.instance = instance;
        this.module = module;
        this.number = number;
    }

    numbered(number: uint32): ModuleKey {
        return new ModuleKey(this.instance, this.module, number);
    }

    text(): uint32 | null {
        return this.number === 0 ? null : this.number;
    }

    valid(): boolean {
        return validLabel(this.instance) && validLabel(this.module);
    }

    // The source of the language itself. No module of a project has an empty name.
    language(): boolean {
        return this.instance === "";
    }

    // That of the language comes last.
    compare(other: ModuleKey): int32 {
        if (this.language() !== other.language()) {
            return this.language() ? 1 : -1;
        }
        const order = compareScalars(this.instance, other.instance);
        if (order !== 0) {
            return order;
        }
        const second = compareScalars(this.module, other.module);
        return second !== 0 ? second : this.number < other.number ? -1 : this.number > other.number ? 1 : 0;
    }
}

// A public export selected by the project for one private driver role.
export class DriverInput implements ImplicitlyCopyable {
    readonly slot: string;
    readonly key: ModuleKey;
    readonly exported: string;

    constructor(slot: owned<string>, key: ModuleKey, exported: owned<string>) {
        this.slot = slot;
        this.key = key;
        this.exported = exported;
    }
}

// Admission chooses the private exports once, for both their source and their binding.
export class DriverSource implements ImplicitlyCopyable {
    readonly key: ModuleKey;
    readonly registration: ModuleKey;
    readonly launch: string;
    readonly worker: string | null;
    readonly start: boolean;

    constructor(
        key: ModuleKey,
        registration: ModuleKey,
        launch: owned<string>,
        worker: owned<string | null>,
        application: boolean,
    ) {
        this.key = key;
        this.registration = registration;
        this.launch = launch;
        this.worker = worker;
        this.start = application;
    }
}

export class SourcePaths implements ImplicitlyCopyable {
    readonly logical: string;
    readonly physical: string;
    readonly diagnostic: string;

    constructor(logical: owned<string>, physical: owned<string>, diagnostic: owned<string>) {
        this.logical = logical;
        this.physical = physical;
        this.diagnostic = diagnostic;
    }
}

// A module that a target has described. It has for each import of its text the module that it leads to.
export class DescribedUnit {
    readonly references: IdList<ModuleKey>;
    constructor(references: owned<IdList<ModuleKey>>) {
        this.references = move(references);
    }
}

// The file for all targets of a module that has a file for this target. Only its headers count.
export class FormUnit implements ImplicitlyCopyable {
    readonly module: ModuleId;
    constructor(module: ModuleId) {
        this.module = module;
    }
}

export class UnitSource {
    // This file declares the shared public surface of a multi-target package.
    shared: boolean;
    private readonly identity: ModuleId;
    private readonly name: ModuleKey;
    private readonly paths: SourcePaths;
    private readonly content: SourceText;
    // Null for a file that is a module of the program.
    private readonly role: DescribedUnit | FormUnit | null;

    constructor(
        id: ModuleId,
        key: ModuleKey,
        paths: SourcePaths,
        text: SourceText,
        role: owned<DescribedUnit | FormUnit | null>,
    ) {
        this.shared = false;
        this.identity = id;
        this.name = key;
        this.paths = paths;
        this.content = text;
        this.role = move(role);
    }

    // A text of `code` in this file.
    computed(id: ModuleId, number: uint32, text: SourceText): UnitSource {
        return new UnitSource(id, this.name.numbered(number), this.paths, text, null);
    }

    id(): ModuleId {
        return this.identity;
    }

    key(): ModuleKey {
        return this.name;
    }

    logicalPath(): borrow<string, this> {
        return this.paths.logical;
    }

    physicalPath(): borrow<string, this> {
        return this.paths.physical;
    }

    diagnosticPath(): borrow<string, this> {
        return this.paths.diagnostic;
    }

    // True for a file for all targets that is not in force.
    form(): boolean {
        return this.inForce() !== null;
    }

    // The module that is in force instead of this file.
    inForce(): ModuleId | null {
        const role: borrow<DescribedUnit | FormUnit | null> = this.role;
        return is<FormUnit>(role) ? role.module : null;
    }

    // Whether a target has described this module. It has what the sources ask for and not everything that is there.
    described(): boolean {
        const role: borrow<DescribedUnit | FormUnit | null> = this.role;
        return is<DescribedUnit>(role);
    }

    reference(slot: uint32): ModuleId | null {
        const role: borrow<DescribedUnit | FormUnit | null> = this.role;
        return is<DescribedUnit>(role) ? role.references.at(slot) : null;
    }

    text(): SourceText {
        return this.content;
    }
}
