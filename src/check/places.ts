import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export class Place {
    readonly ordinal: uint32;
    readonly root: NodeId;
    readonly storage: TypeId;
    readonly parent: Place | null;
    readonly field: DeclarationId | null;
    readonly depth: uint32;
    readonly uncertain: Place | null;
    readonly indexed: boolean;
    readonly element: uint32 | null;
    readonly dynamicElement: boolean;
    readonly grant: "Mut" | "Read" | null;

    constructor(ordinal: uint32, root: NodeId, storage: TypeId, parent: Place | null, element: uint32 | null,
        dynamicElement: boolean, field: DeclarationId | null, grant: "Mut" | "Read" | null) {
        this.grant = parent === null ? grant : parent.grant;
        this.field = field;
        this.ordinal = ordinal;
        this.root = root;
        this.storage = storage;
        this.parent = parent;
        this.element = element;
        this.dynamicElement = dynamicElement;
        this.indexed = dynamicElement || element !== null || (parent !== null && parent.indexed);
        this.uncertain = parent === null ? null : parent.uncertain ?? (dynamicElement ? parent : null);
        this.depth = parent === null ? 0 : parent.depth + 1;
    }

    overlaps(other: Place): boolean {
        const left = this.uncertain ?? this;
        const right = other.uncertain ?? other;
        return left.depth <= right.depth ? left.contains(right) : right.contains(left);
    }

    contains(other: Place): boolean {
        if (this.root.index() !== other.root.index()) return false;
        let current = other;
        while (current.depth > this.depth && current.parent !== null) current = current.parent;
        return current.ordinal === this.ordinal;
    }
}

export class Places {
    private roots: PairIndex;
    private steps: uint32;
    private fields: PairIndex;
    private elements: PairIndex | null;
    private payloads: PairIndex | null;
    private projections: PairIndex;
    private records: List<Place>;
    private active: PairIndex;
    private children: List<List<Place>>;

    constructor() {
        this.roots = new PairIndex();
        this.steps = 0;
        this.fields = new PairIndex();
        this.elements = null;
        this.payloads = null;
        this.projections = new PairIndex();
        this.records = createList<Place>();
        this.active = new PairIndex();
        this.children = createList<List<Place>>();
    }

    lookup(binding: NodeId, storage: TypeId): Place | null {
        const slot = this.roots.lookup(binding.index(), storage.index());
        return slot === null ? null : rowAt(this.records, slot);
    }

    root(this: mut<Places>, binding: NodeId, storage: TypeId, grant: "Mut" | "Read" | null): Place {
        const position = rowCount(this.records);
        const previous = this.roots.insert(binding.index(), storage.index(), position);
        if (previous !== null) return rowAt(this.records, previous);
        const place = new Place(position, binding, storage, null, null, false, null, grant);
        appendRow(this.records, place);
        return place;
    }

    project(this: mut<Places>, parent: Place, field: DeclarationId, storage: TypeId): Place {
        return this.projected(parent, this.fields, field.index(), storage, null, field);
    }

    payload(this: mut<Places>, parent: Place, storage: TypeId): Place {
        if (this.payloads === null) this.payloads = new PairIndex();
        return this.projected(parent, this.payloads, 0, storage, null, null);
    }

    element(this: mut<Places>, parent: Place, index: uint32 | null, storage: TypeId): Place {
        if (index === null) {
            const place = new Place(rowCount(this.records), parent.root, storage, parent, null, true, null, null);
            appendRow(this.records, place);
            return place;
        }
        if (this.elements === null) this.elements = new PairIndex();
        return this.projected(parent, this.elements, index, storage, index, null);
    }

    append(this: mut<Places>, parent: Place, step: Place): Place {
        if (step.parent === null) throw new Error("Expected a place projection");
        if (step.field !== null) return this.project(parent, step.field, step.storage);
        if (step.dynamicElement || step.element !== null) return this.element(parent, step.element, step.storage);
        return this.payload(parent, step.storage);
    }

    private projected(this: mut<Places>, parent: Place, table: mut<PairIndex>, key: uint32, storage: TypeId,
        element: uint32 | null, field: DeclarationId | null): Place {
        const step = table.insert(key, storage.index(), this.steps) ?? this.steps;
        if (step === this.steps) this.steps += 1;
        const position = rowCount(this.records);
        const previous = this.projections.insert(parent.ordinal, step, position);
        if (previous !== null) return rowAt(this.records, previous);
        const place = new Place(position, parent.root, storage, parent, element, false, field, null);
        appendRow(this.records, place);
        return place;
    }

    track(this: mut<Places>, place: Place): void {
        let current = place;
        while (current.parent !== null) {
            if (this.active.insert(current.ordinal, 0, 0) !== null) return;
            const parent = current.parent;
            const next = rowCount(this.children);
            const prior = this.active.insert(parent.ordinal, 1, next);
            if (prior === null) appendRow(this.children, createList<Place>());
            appendRow(editRow(this.children, prior ?? next), current);
            current = parent;
        }
    }

    trackedChildren(place: Place): List<Place> | null {
        const slot = this.active.lookup(place.ordinal, 1);
        return slot === null ? null : rowAt(this.children, slot);
    }
}
