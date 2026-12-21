import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Error, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export class PlaceId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    index(): uint32 { return this.position; }
}

export class Place implements ImplicitlyCopyable {
    readonly id: PlaceId;
    readonly root: NodeId;
    readonly storage: TypeId;
    readonly parent: PlaceId | null;
    readonly field: DeclarationId | null;
    readonly depth: uint32;
    readonly uncertain: PlaceId | null;
    readonly indexed: boolean;
    readonly element: uint32 | null;
    readonly dynamicElement: boolean;
    readonly grant: "Mut" | "Read" | null;

    constructor(ordinal: uint32, root: NodeId, storage: TypeId, parent: Place | null, element: uint32 | null,
        dynamicElement: boolean, field: DeclarationId | null, grant: "Mut" | "Read" | null) {
        this.grant = parent === null ? grant : parent.grant;
        this.field = field;
        this.id = new PlaceId(ordinal);
        this.root = root;
        this.storage = storage;
        this.parent = parent === null ? null : parent.id;
        this.element = element;
        this.dynamicElement = dynamicElement;
        this.indexed = dynamicElement || element !== null || (parent !== null && parent.indexed);
        this.uncertain = parent === null ? null : parent.uncertain ?? (dynamicElement ? parent.id : null);
        this.depth = parent === null ? 0 : parent.depth + 1;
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
    private children: List<List<PlaceId>>;

    constructor() {
        this.roots = new PairIndex();
        this.steps = 0;
        this.fields = new PairIndex();
        this.elements = null;
        this.payloads = null;
        this.projections = new PairIndex();
        this.records = createList<Place>();
        this.active = new PairIndex();
        this.children = createList<List<PlaceId>>();
    }

    at(id: PlaceId): Place { return rowAt(this.records, id.index()); }

    parent(place: Place): Place | null {
        return place.parent === null ? null : this.at(place.parent);
    }

    prefix(place: Place): Place {
        return place.uncertain === null ? place : this.at(place.uncertain);
    }

    overlaps(first: Place, second: Place): boolean {
        const left = this.prefix(first);
        const right = this.prefix(second);
        return left.depth <= right.depth ? this.contains(left, right) : this.contains(right, left);
    }

    contains(outer: Place, inner: Place): boolean {
        if (outer.root.index() !== inner.root.index()) return false;
        let current = inner;
        while (current.depth > outer.depth && current.parent !== null) current = this.at(current.parent);
        return current.id.index() === outer.id.index();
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
        const step = this.fields.insert(field.index(), storage.index(), this.steps);
        return this.projected(parent, step, storage, null, field);
    }

    payload(this: mut<Places>, parent: Place, storage: TypeId): Place {
        if (this.payloads === null) this.payloads = new PairIndex();
        const step = this.payloads.insert(0, storage.index(), this.steps);
        return this.projected(parent, step, storage, null, null);
    }

    element(this: mut<Places>, parent: Place, index: uint32 | null, storage: TypeId): Place {
        if (index === null) {
            const place = new Place(rowCount(this.records), parent.root, storage, parent, null, true, null, null);
            appendRow(this.records, place);
            return place;
        }
        if (this.elements === null) this.elements = new PairIndex();
        const step = this.elements.insert(index, storage.index(), this.steps);
        return this.projected(parent, step, storage, index, null);
    }

    append(this: mut<Places>, parent: Place, step: Place): Place {
        if (step.parent === null) throw new Error("Expected a place projection");
        if (step.field !== null) return this.project(parent, step.field, step.storage);
        if (step.dynamicElement || step.element !== null) return this.element(parent, step.element, step.storage);
        return this.payload(parent, step.storage);
    }

    private projected(this: mut<Places>, parent: Place, existing: uint32 | null, storage: TypeId,
        element: uint32 | null, field: DeclarationId | null): Place {
        const step = existing ?? this.steps;
        if (existing === null) this.steps += 1;
        const position = rowCount(this.records);
        const previous = this.projections.insert(parent.id.index(), step, position);
        if (previous !== null) return rowAt(this.records, previous);
        const place = new Place(position, parent.root, storage, parent, element, false, field, null);
        appendRow(this.records, place);
        return place;
    }

    track(this: mut<Places>, place: Place): void {
        let current = place;
        while (current.parent !== null) {
            if (this.active.insert(current.id.index(), 0, 0) !== null) return;
            const parent = this.at(current.parent);
            const next = rowCount(this.children);
            const prior = this.active.insert(parent.id.index(), 1, next);
            if (prior === null) appendRow(this.children, createList<PlaceId>());
            appendRow(editRow(this.children, prior ?? next), current.id);
            current = parent;
        }
    }

    trackedChildren(place: Place): borrow<List<PlaceId>> | null {
        const slot = this.active.lookup(place.id.index(), 1);
        return slot === null ? null : rowAt(this.children, slot);
    }
}
