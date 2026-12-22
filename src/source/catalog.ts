import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { Error, move, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { rowAt, rowCount, type List } from "../platform/list.js";
import type { SourceText } from "../platform/text.js";
import type { ExternalRules } from "./external.js";
import type { ProjectLimits } from "./limits.js";
import { UnitSource, type ModuleId, type ModuleKey, type SourcePaths } from "./project.js";

// Module identities survive transfer of their text to the selected syntax trees.
export class Catalog {
    private keys: Arena<ModuleKey>;
    private files: Table<ModuleKey, UnitSource | null>;

    constructor() {
        this.keys = new Arena<ModuleKey>();
        this.files = new Table<ModuleKey, UnitSource | null>();
    }

    add(this: mut<Catalog>, key: ModuleKey, paths: SourcePaths, text: SourceText,
        contracts: owned<List<ExternalRules> | null>): void {
        const id = this.keys.add(key);
        this.files.append(new UnitSource(id, key, paths, text, move(contracts)));
    }

    count(): uint32 { return this.keys.count(); }

    keyAt(position: uint32): ModuleKey {
        return this.keys.at(new Id<ModuleKey>(position));
    }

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

export class Selection {
    readonly application: boolean;
    readonly prelude: boolean;
    readonly roots: List<ModuleKey>;

    constructor(application: boolean, prelude: boolean, roots: owned<List<ModuleKey>>) {
        this.application = application;
        this.prelude = prelude;
        this.roots = move(roots);
    }
}

export class AdmittedProject {
    readonly prelude: boolean;
    private readonly selection: Selection;
    private readonly routes: List<Route>;
    private readonly bounds: ProjectLimits;
    private catalog: Catalog;

    constructor(selection: owned<Selection>, limits: ProjectLimits, catalog: owned<Catalog>, routes: owned<List<Route>>) {
        this.prelude = selection.prelude;
        this.selection = move(selection);
        this.bounds = limits;
        this.catalog = move(catalog);
        this.routes = move(routes);
    }

    isApplication(): boolean { return this.selection.application; }
    rootCount(): uint32 { return rowCount(this.selection.roots); }
    rootAt(index: uint32): ModuleKey { return rowAt(this.selection.roots, index); }
    mappingCount(): uint32 { return rowCount(this.routes); }
    mapping(position: uint32): Route { return rowAt(this.routes, position); }
    limits(): ProjectLimits { return this.bounds; }
    count(): uint32 { return this.catalog.count(); }
    keyAt(position: uint32): ModuleKey { return this.catalog.keyAt(position); }
    unit(id: owned<ModuleId>): borrow<UnitSource, this> { return this.catalog.unit(id); }
    takeUnit(this: mut<AdmittedProject>, id: ModuleId): UnitSource { return this.catalog.take(id); }
}
