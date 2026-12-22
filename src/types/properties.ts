import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { libraryAtomic, libraryError, libraryFin, libraryFixedArray, libraryGuard, libraryMutex,
    librarySequence, libraryShared, libraryTask, libraryWeak } from "../names/standard.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { kindNever, kindVoid } from "./domains.js";
import type { Sequences } from "./sequences.js";
import { ClassType, InterfaceType, LibraryType, Primitive, Signature, StaticValue, UnionType,
    type PassingMode, type TypeId, type TypeRow } from "./type-rows.js";

export class Properties implements ImplicitlyCopyable {
    readonly borrows: boolean;
    readonly bitwise: boolean;
    readonly sendable: boolean;
    readonly shareable: boolean;

    constructor(borrows: boolean, bitwise: boolean, sendable: boolean, shareable: boolean) {
        this.borrows = borrows;
        this.bitwise = bitwise;
        this.sendable = sendable;
        this.shareable = shareable;
    }

    including(other: Properties): Properties {
        return new Properties(this.borrows || other.borrows, this.bitwise && other.bitwise,
            this.sendable && other.sendable, this.shareable && other.shareable);
    }

    same(other: Properties): boolean {
        return this.borrows === other.borrows && this.bitwise === other.bitwise
            && this.sendable === other.sendable && this.shareable === other.shareable;
    }
}

const plain = new Properties(false, true, true, true);
const resource = new Properties(false, false, true, true);
const unknownContent = new Properties(true, false, false, false);
const readView = new Properties(true, true, false, false);
const producer = new Properties(false, false, true, false);

function through(container: TypeRow, item: Properties): Properties {
    const shape = container.shape;
    if (!is<LibraryType>(shape)) return item;
    const family = shape.family;
    if (family.same(libraryShared) || family.same(libraryWeak)) {
        const safe = item.sendable && item.shareable;
        return new Properties(item.borrows, false, safe, safe);
    }
    if (family.same(libraryMutex)) return new Properties(item.borrows, false, item.sendable, item.sendable);
    if (family.same(libraryTask) || family.same(librarySequence)) {
        return new Properties(item.borrows, false, item.sendable, false);
    }
    return item;
}

class Component {
    facts: Properties | null;
    containers: IdList<TypeRow>;

    constructor() {
        this.facts = null;
        this.containers = new IdList<TypeRow>();
    }
}

// An edge points from a stored value to each place whose answers depend on it.
// The graph is private to publication. Only the final table survives.
export class Components {
    private nodes: Table<TypeRow, Component>;
    private pending: IdList<TypeRow>;

    constructor(count: uint32) {
        this.nodes = new Table<TypeRow, Component>();
        this.pending = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            this.nodes.append(new Component());
            this.pending.append(new Id<TypeRow>(i));
        }
    }

    declare(this: mut<Components>, type: TypeId, reference: boolean, hook: boolean): void {
        this.nodes.edit(type).facts = reference || hook ? resource : plain;
    }

    private include(this: mut<Components>, type: TypeId, facts: Properties): void {
        const prior: Properties | null = this.nodes.at(type).facts;
        if (prior === null) throw new Error("Missing class layout");
        this.nodes.edit(type).facts = prior.including(facts);
    }

    field(this: mut<Components>, type: TypeId, item: TypeId, mode: PassingMode): void {
        if (mode.owned()) this.nodes.edit(item).containers.append(type);
        else this.include(type, mode.read() ? readView : unknownContent);
    }

    restrict(this: mut<Components>, type: TypeId, sendable: boolean, shareable: boolean): void {
        this.include(type, new Properties(false, true, sendable, shareable));
    }

    private library(this: mut<Components>, type: TypeId, shape: LibraryType, rows: Arena<TypeRow>,
        sequences: Sequences): Properties {
        const family = shape.family;
        if (family.same(libraryFin)) return plain;
        if (family.same(libraryGuard)) return unknownContent;
        if (family.same(libraryError) || family.same(libraryAtomic)) return resource;
        const item = sequences.argument(shape.actuals, 0);
        if (family.same(libraryFixedArray)) {
            const extent = rows.at(sequences.argument(shape.actuals, 1)).shape;
            if (!is<StaticValue>(extent)) throw new Error("Missing closed extent");
            if (extent.bits.low !== 0) this.nodes.edit(item).containers.append(type);
            return plain;
        }
        if (family.same(libraryTask) || family.same(librarySequence)) {
            if (!rows.at(item).kind().same(kindVoid)) this.nodes.edit(item).containers.append(type);
            return producer;
        }
        if (family.same(libraryShared) || family.same(libraryWeak) || family.same(libraryMutex)) {
            this.nodes.edit(item).containers.append(type);
            return resource;
        }
        throw new Error("Unknown library storage");
    }

    private seed(this: mut<Components>, type: TypeId, rows: Arena<TypeRow>, sequences: Sequences): Properties | null {
        const row = rows.at(type);
        if (row.open || row.patterned) return null;
        const shape = row.shape;
        if (is<ClassType>(shape)) return this.nodes.at(type).facts;
        if (is<Signature>(shape) || is<InterfaceType>(shape)) return unknownContent;
        if (is<Primitive>(shape)) {
            if (shape.domain.same(kindNever) || shape.domain.same(kindVoid)) return null;
            return plain;
        }
        if (is<LibraryType>(shape)) return this.library(type, shape, rows, sequences);
        if (is<UnionType>(shape)) {
            for (let slot: uint32 = 0; slot < shape.alternatives.count; slot += 1) {
                const arm = sequences.argument(shape.alternatives, slot);
                this.nodes.edit(arm).containers.append(type);
            }
            return plain;
        }
        return null;
    }

    private propagate(this: mut<Components>, type: TypeId, item: Properties | null, row: TypeRow): void {
        const prior: Properties | null = this.nodes.at(type).facts;
        if (prior === null) return;
        const next = item === null ? null : prior.including(through(row, item));
        if (next !== null && prior.same(next)) return;
        this.nodes.edit(type).facts = next;
        this.pending.append(type);
    }

    solve(this: mut<Components>, rows: Arena<TypeRow>, sequences: Sequences): Table<TypeRow, Properties | null> {
        const count = rows.count();
        if (count !== this.nodes.count()) throw new Error("Type store changed during publication");
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            const facts = this.seed(type, rows, sequences);
            this.nodes.edit(type).facts = facts;
        }
        while (this.pending.count() > 0) {
            const item = this.pending.pop();
            const facts: Properties | null = this.nodes.at(item).facts;
            const uses = this.nodes.at(item).containers.count();
            for (let i: uint32 = 0; i < uses; i += 1) {
                const parent = this.nodes.at(item).containers.at(i);
                this.propagate(parent, facts, rows.at(parent));
            }
        }
        let result = new Table<TypeRow, Properties | null>();
        for (let i: uint32 = 0; i < count; i += 1) result.append(this.nodes.at(new Id<TypeRow>(i)).facts);
        return move(result);
    }
}
