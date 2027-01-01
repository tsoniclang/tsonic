import { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Table } from "../base/identity/table.js";
import { TextIndex } from "../base/text/text-index.js";
import { Extent, Units } from "../base/text/units.js";
import {
    Error,
    is,
    move,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../platform/list.js";
import { createText, appendText, finishText } from "../platform/unicode.js";
import type { SourceText } from "../platform/text.js";
import {
    type DescribedUnit,
    FormUnit,
    UnitSource,
    type ModuleId,
    type ModuleKey,
    type SourcePaths,
} from "./project.js";
import type { Span } from "./span.js";

export class TargetSet {
    private names: List<string>;
    constructor() {
        this.names = createList<string>();
    }
    add(this: mut<TargetSet>, name: string): boolean {
        if (this.has(name)) {
            return false;
        }
        appendRow(this.names, name);
        return true;
    }
    private has(name: string): boolean {
        for (let i: uint32 = 0; i < rowCount(this.names); i += 1) {
            if (rowAt(this.names, i) === name) {
                return true;
            }
        }
        return false;
    }
    covers(required: TargetSet): boolean {
        // Unannotated inputs, including language modules, have no target restriction.
        if (rowCount(this.names) === 0) {
            return true;
        }
        for (let i: uint32 = 0; i < rowCount(required.names); i += 1) {
            if (!this.has(rowAt(required.names, i))) {
                return false;
            }
        }
        return true;
    }
    listed(): string {
        let text = createText();
        for (let i: uint32 = 0; i < rowCount(this.names); i += 1) {
            if (i !== 0) {
                appendText(text, ", ");
            }
            appendText(text, rowAt(this.names, i));
        }
        return finishText(text);
    }
    copied(): TargetSet {
        let result = new TargetSet();
        for (let i: uint32 = 0; i < rowCount(this.names); i += 1) {
            appendRow(result.names, rowAt(this.names, i));
        }
        return move(result);
    }
}

// The modules of a project in the order in which they came. Their identities survive the transfer of their text to
// the syntax trees.
export class Catalog {
    private keys: Arena<ModuleKey>;
    private files: Table<ModuleKey, UnitSource | null>;
    // Also of a file that was taken.
    private texts: Table<ModuleKey, SourceText>;
    private packages: TextIndex;
    private names: TextIndex;
    private positions: PairIndex;
    private required: List<TargetSet>;
    // By a module, its file for all targets. The other way round it has the same rows.
    private forms: PairIndex;
    private modules: PairIndex;

    constructor() {
        this.keys = new Arena<ModuleKey>();
        this.files = new Table<ModuleKey, UnitSource | null>();
        this.texts = new Table<ModuleKey, SourceText>();
        this.packages = new TextIndex(0xffff_ffff);
        this.names = new TextIndex(0xffff_ffff);
        this.positions = new PairIndex();
        this.required = createList<TargetSet>();
        this.forms = new PairIndex();
        this.modules = new PairIndex();
    }

    add(
        this: mut<Catalog>,
        key: ModuleKey,
        paths: SourcePaths,
        text: SourceText,
        role: owned<DescribedUnit | FormUnit | null>,
        shared: boolean,
    ): ModuleId {
        const owner = this.packages.intern(key.instance);
        const name = this.names.intern(key.module);
        if (owner === null || name === null) {
            throw new Error("Too many names of modules");
        }
        const id = this.keys.add(key);
        if (this.positions.insert(owner, name, id.position) !== null) {
            throw new Error("Repeated module");
        }
        if (is<FormUnit>(role)) {
            this.forms.insert(role.module.position, 0, id.position);
            this.modules.insert(id.position, 0, role.module.position);
        }
        let file = new UnitSource(id, key, paths, text, move(role));
        file.shared = shared;
        this.files.append(move(file));
        this.texts.append(text);
        appendRow(this.required, new TargetSet());
        return id;
    }

    find(key: ModuleKey): ModuleId | null {
        const owner = this.packages.lookup(key.instance);
        const name = this.names.lookup(key.module);
        if (owner === null || name === null) {
            return null;
        }
        const position = this.positions.lookup(owner, name);
        return position === null ? null : new Id<ModuleKey>(position);
    }

    offsets(id: ModuleId): Units {
        return new Units(this.texts.at(id).content());
    }

    // A file for all targets that is not in force is no module of the program.
    module(key: ModuleKey): ModuleId | null {
        const id = this.find(key);
        return id === null || this.modules.lookup(id.position, 0) !== null ? null : id;
    }

    // The file for all targets of a module that has one for this target.
    form(id: ModuleId): ModuleId | null {
        const position = this.forms.lookup(id.position, 0);
        return position === null ? null : new Id<ModuleKey>(position);
    }

    formCount(): uint32 {
        return this.modules.count();
    }
    formAt(position: uint32): ModuleId {
        return new Id<ModuleKey>(this.modules.leftAt(position));
    }
    // The module that is in force instead of this file.
    inForce(form: ModuleId): ModuleId | null {
        const position = this.modules.lookup(form.position, 0);
        return position === null ? null : new Id<ModuleKey>(position);
    }

    hasPackage(instance: string): boolean {
        return this.packages.lookup(instance) !== null;
    }
    count(): uint32 {
        return this.keys.count();
    }
    key(id: ModuleId): borrow<ModuleKey, this> {
        return this.keys.at(id);
    }

    use(this: mut<Catalog>, id: ModuleId, name: string): boolean {
        return editRow(this.required, id.position).add(name);
    }
    targets(id: ModuleId): borrow<TargetSet, this> {
        return rowAt(this.required, id.position);
    }

    unit(id: owned<ModuleId>): borrow<UnitSource, this> {
        const file = this.files.at(id);
        if (file === null) {
            throw new Error("Source unit already transferred");
        }
        return file;
    }

    take(this: mut<Catalog>, id: ModuleId): UnitSource {
        const file = this.files.exchange(id, null);
        if (file === null) {
            throw new Error("Repeated source discovery");
        }
        return move(file);
    }
}

// Places as the caller sees them. Each text is read once, however many places are asked for.
export class Extents {
    private readonly catalog: borrow<Catalog, catalog>;
    private units: List<Units>;

    constructor(catalog: Catalog) {
        this.catalog = catalog;
        this.units = createList<Units>();
        for (let position: uint32 = 0; position < catalog.count(); position += 1) {
            appendRow(this.units, catalog.offsets(new Id<ModuleKey>(position)));
        }
    }

    // A place without a text here comes from the caller, or is in the source of the language.
    at(span: Span): Extent {
        const id = this.catalog.find(span.key());
        if (id === null) {
            return new Extent(span.start(), span.end());
        }
        return rowAt(this.units, id.position).extent(span.start(), span.end());
    }
}

export class Route implements ImplicitlyCopyable {
    readonly owner: string;
    readonly specifier: string;
    readonly destination: ModuleKey;

    constructor(owner: owned<string>, specifier: owned<string>, destination: ModuleKey) {
        this.owner = owner;
        this.specifier = specifier;
        this.destination = destination;
    }
}
