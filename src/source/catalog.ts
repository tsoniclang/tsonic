import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Error, move, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { SourceText } from "../platform/text.js";
import type { ExternalRules } from "./external.js";
import { UnitSource, type ModuleId, type ModuleKey, type SourcePaths } from "./project.js";

// The modules of a project in the order in which they came. Their identities survive the transfer of their text to
// the syntax trees.
export class Catalog {
    private keys: Arena<ModuleKey>;
    private files: Table<ModuleKey, UnitSource | null>;
    private packages: TextIndex;
    private names: TextIndex;
    private positions: PairIndex;
    // One for a module that exists for this target only.
    private restrictions: Uint32Vector;

    constructor() {
        this.keys = new Arena<ModuleKey>();
        this.files = new Table<ModuleKey, UnitSource | null>();
        this.packages = new TextIndex(0xffff_ffff);
        this.names = new TextIndex(0xffff_ffff);
        this.positions = new PairIndex();
        this.restrictions = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Catalog>, key: ModuleKey, paths: SourcePaths, text: SourceText,
        contracts: owned<List<ExternalRules> | null>): ModuleId {
        const owner = this.packages.intern(key.instance);
        const name = this.names.intern(key.module);
        if (owner === null || name === null) throw new Error("Too many names of modules");
        const id = this.keys.add(key);
        if (this.positions.insert(owner, name, id.position) !== null) throw new Error("Repeated module");
        this.files.append(new UnitSource(id, key, paths, text, move(contracts)));
        this.restrictions.append(0);
        return id;
    }

    find(key: ModuleKey): ModuleId | null {
        const owner = this.packages.lookup(key.instance);
        const name = this.names.lookup(key.module);
        if (owner === null || name === null) return null;
        const position = this.positions.lookup(owner, name);
        return position === null ? null : new Id<ModuleKey>(position);
    }

    hasPackage(instance: string): boolean { return this.packages.lookup(instance) !== null; }
    count(): uint32 { return this.keys.count(); }
    key(id: ModuleId): ModuleKey { return this.keys.at(id); }

    restrict(this: mut<Catalog>, id: ModuleId): void { this.restrictions.replace(id.position, 1); }
    restricted(id: ModuleId): boolean { return this.restrictions.at(id.position) !== 0; }

    unit(id: owned<ModuleId>): borrow<UnitSource, this> {
        const file = this.files.at(id);
        if (file === null) throw new Error("Source unit already transferred");
        return file;
    }

    take(this: mut<Catalog>, id: ModuleId): UnitSource {
        const file = this.files.exchange(id, null);
        if (file === null) throw new Error("Repeated source discovery");
        return move(file);
    }
}

export class Route implements ImplicitlyCopyable {
    readonly owner: string;
    readonly specifier: string;
    readonly destination: ModuleKey;

    constructor(owner: string, specifier: string, destination: ModuleKey) {
        this.owner = owner;
        this.specifier = specifier;
        this.destination = destination;
    }
}
