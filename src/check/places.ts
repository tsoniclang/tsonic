import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export class Place {
    readonly ordinal: uint32;
    readonly root: NodeId;
    readonly storage: TypeId;
    readonly parent: Place | null;
    readonly depth: uint32;

    constructor(ordinal: uint32, root: NodeId, storage: TypeId, parent: Place | null) {
        this.ordinal = ordinal;
        this.root = root;
        this.storage = storage;
        this.parent = parent;
        this.depth = parent === null ? 0 : parent.depth + 1;
    }

    contains(other: Place): boolean {
        if (this.root.index() !== other.root.index()) return false;
        let current = other;
        while (current.depth > this.depth && current.parent !== null) current = current.parent;
        return current.ordinal === this.ordinal;
    }
}

export class Places {
    private roots = new PairIndex();
    private fields = new PairIndex();
    private projections = new PairIndex();
    private records = new List<Place>();
    private active = new PairIndex();
    private children = new List<List<Place>>();

    lookup(binding: NodeId, storage: TypeId): Place | null {
        const slot = this.roots.lookup(binding.index(), storage.index());
        return slot === null ? null : this.records.at(slot);
    }

    root(this: mut<Places>, binding: NodeId, storage: TypeId): Place {
        const position = this.records.count();
        const previous = this.roots.insert(binding.index(), storage.index(), position);
        if (previous !== null) return this.records.at(previous);
        const place = new Place(position, binding, storage, null);
        this.records.append(place);
        return place;
    }

    project(this: mut<Places>, parent: Place, field: DeclarationId, storage: TypeId): Place {
        const next = this.fields.count();
        const step = this.fields.insert(field.index(), storage.index(), next) ?? next;
        const position = this.records.count();
        const previous = this.projections.insert(parent.ordinal, step, position);
        if (previous !== null) return this.records.at(previous);
        const place = new Place(position, parent.root, storage, parent);
        this.records.append(place);
        return place;
    }

    track(this: mut<Places>, place: Place): void {
        let current = place;
        while (current.parent !== null) {
            if (this.active.insert(current.ordinal, 0, 0) !== null) return;
            const parent = current.parent;
            const next = this.children.count();
            const prior = this.active.insert(parent.ordinal, 1, next);
            if (prior === null) this.children.append(new List<Place>());
            this.children.at(prior ?? next).append(current);
            current = parent;
        }
    }

    trackedChildren(place: Place): List<Place> | null {
        const slot = this.active.lookup(place.ordinal, 1);
        return slot === null ? null : this.children.at(slot);
    }
}
