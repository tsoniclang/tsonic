import { IdList } from "../base/id-list.js";
import { type DeclarationList } from "../base/id-lists.js";
import type { Types } from "../types/formation.js";
import type { ResultBinding, ResultBindingId } from "../types/origins.js";
import { type DeclarationId, type TypeId, type DeclarationDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";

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
    readonly grant: ResultBindingId | null;

    constructor(ordinal: uint32, root: NodeId, storage: TypeId, parent: Place | null, element: uint32 | null,
        dynamicElement: boolean, field: DeclarationId | null, grant: ResultBindingId | null) {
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

export class SupportPath implements ImplicitlyCopyable {
    readonly first: uint32;
    private readonly count: uint32;
    readonly common: boolean;

    constructor(first: uint32, count: uint32, common: boolean) {
        this.first = first;
        this.count = count;
        this.common = common;
    }

    fieldCount(): uint32 { return this.count; }

    suffix(skip: uint32): SupportPath | null {
        return skip >= this.count ? null : new SupportPath(this.first + skip, this.count - skip, this.common);
    }
}

class SupportPaths {
    private fields: DeclarationList;
    private prefixes: PairIndex;
    private keys: PairIndex | null;

    constructor() {
        this.fields = new IdList<DeclarationDomain>();
        this.prefixes = new PairIndex();
        this.keys = null;
    }

    key(this: mut<SupportPaths>, path: SupportPath, flags: uint32): uint32 {
        if (this.keys === null) this.keys = new PairIndex();
        let key = flags;
        for (let index: uint32 = 0; index < path.fieldCount(); index += 1) {
            const field = this.field(path, index);
            const next = this.keys.count() + 16;
            key = this.keys.insert(key, field.position, next) ?? next;
        }
        return key;
    }

    field(path: SupportPath, index: uint32): DeclarationId {
        if (index >= path.fieldCount()) throw new Error("Invalid support field");
        return this.fields.at(path.first + index);
    }

    private finish(this: mut<SupportPaths>, first: uint32, common: boolean): SupportPath {
        // Positive prefixes name edges. Left key zero names their completed ranges.
        let prefix: uint32 = 1;
        const end = this.fields.count();
        for (let index = first; index < end; index += 1) {
            const next = this.prefixes.count() + 2;
            prefix = this.prefixes.insert(prefix, this.fields.at(index).position, next) ?? next;
        }
        const previous = this.prefixes.insert(0, prefix, first);
        if (previous !== null) this.fields.truncate(first);
        return new SupportPath(previous ?? first, end - first, common);
    }

    private append(this: mut<SupportPaths>, path: SupportPath, skip: uint32): void {
        for (let index = skip; index < path.fieldCount(); index += 1) {
            const field = this.field(path, index);
            this.fields.append(field);
        }
    }

    install(this: mut<SupportPaths>, records: List<Place>, into: Place, path: SupportPath | null): SupportPath {
        const first = this.fields.count();
        for (let current = into; current.parent !== null; current = rowAt(records, current.parent.index())) {
            if (current.field === null) this.fields.truncate(first);
            else this.fields.append(current.field);
        }
        this.fields.reverseFrom(first);
        if (path !== null && !into.indexed) this.append(path, 0);
        return this.finish(first, path === null || path.common);
    }

    map(this: mut<SupportPaths>, binding: ResultBinding, slot: uint32, path: SupportPath | null): SupportPath {
        const first = this.fields.count();
        const origin = binding.at(slot);
        for (let index: uint32 = 0; index < origin.fieldCount(); index += 1) this.fields.append(binding.field(slot, index));
        if (path === null) return this.finish(first, origin.shape.common());
        if (origin.inputDepth === null) throw new Error("Missing selected input path");
        this.append(path, origin.inputDepth);
        return this.finish(first, path.common);
    }
}

export class Places {
    private supports: SupportPaths | null;
    private roots: PairIndex;
    private returns: PairIndex | null;
    private steps: uint32;
    private fields: PairIndex;
    private elements: PairIndex | null;
    private payloads: PairIndex | null;
    private projections: PairIndex;
    private records: List<Place>;
    private active: PairIndex;
    private children: List<List<PlaceId>>;

    constructor() {
        this.supports = null;
        this.roots = new PairIndex();
        this.returns = null;
        this.steps = 0;
        this.fields = new PairIndex();
        this.elements = null;
        this.payloads = null;
        this.projections = new PairIndex();
        this.records = createList<Place>();
        this.active = new PairIndex();
        this.children = createList<List<PlaceId>>();
    }

    supportKey(this: mut<Places>, path: SupportPath | null, cleanup: boolean, carried: boolean, exclusive: boolean): uint32 {
        let flags: uint32 = exclusive ? 1 : 0;
        if (carried) flags += 2;
        if (cleanup) flags += 4;
        if (path === null || path.common) flags += 8;
        if (path === null || path.fieldCount() === 0) return flags;
        if (this.supports === null) throw new Error("Missing support paths");
        return this.supports.key(path, flags);
    }

    supportField(path: SupportPath, index: uint32): DeclarationId {
        if (this.supports === null) throw new Error("Missing support paths");
        return this.supports.field(path, index);
    }

    installedPath(this: mut<Places>, into: Place, path: SupportPath | null): SupportPath {
        if (this.supports === null) this.supports = new SupportPaths();
        return this.supports.install(this.records, into, path);
    }

    mappedPath(this: mut<Places>, binding: ResultBinding, slot: uint32, path: SupportPath | null): SupportPath {
        if (this.supports === null) this.supports = new SupportPaths();
        return this.supports.map(binding, slot, path);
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
        if (outer.root.position !== inner.root.position) return false;
        let current = inner;
        while (current.depth > outer.depth && current.parent !== null) current = this.at(current.parent);
        return current.id.index() === outer.id.index();
    }

    lookup(binding: NodeId, storage: TypeId): Place | null {
        const slot = this.roots.lookup(binding.position, storage.position);
        return slot === null ? null : rowAt(this.records, slot);
    }

    root(this: mut<Places>, binding: NodeId, storage: TypeId): Place {
        const position = rowCount(this.records);
        const previous = this.roots.insert(binding.position, storage.position, position);
        if (previous !== null) return rowAt(this.records, previous);
        const place = new Place(position, binding, storage, null, null, false, null, null);
        appendRow(this.records, place);
        return place;
    }

    returned(this: mut<Places>, node: NodeId, types: Types, signature: TypeId): Place {
        if (this.returns === null) this.returns = new PairIndex();
        const position = rowCount(this.records);
        const previous = this.returns.insert(node.position, signature.position, position);
        if (previous !== null) return rowAt(this.records, previous);
        const place = new Place(position, node, types.resultType(signature), null, null, false, null, types.resultBindingId(signature));
        appendRow(this.records, place);
        return place;
    }

    project(this: mut<Places>, parent: Place, field: DeclarationId, storage: TypeId): Place {
        const step = this.fields.insert(field.position, storage.position, this.steps);
        return this.projected(parent, step, storage, null, field);
    }

    payload(this: mut<Places>, parent: Place, storage: TypeId): Place {
        if (this.payloads === null) this.payloads = new PairIndex();
        const step = this.payloads.insert(0, storage.position, this.steps);
        return this.projected(parent, step, storage, null, null);
    }

    element(this: mut<Places>, parent: Place, index: uint32 | null, storage: TypeId): Place {
        if (index === null) {
            const place = new Place(rowCount(this.records), parent.root, storage, parent, null, true, null, null);
            appendRow(this.records, place);
            return place;
        }
        if (this.elements === null) this.elements = new PairIndex();
        const step = this.elements.insert(index, storage.position, this.steps);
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

    groupCount(): uint32 { return rowCount(this.children); }

    childGroup(place: Place): uint32 | null { return this.active.lookup(place.id.index(), 1); }

    childCount(group: uint32): uint32 { return rowCount(rowAt(this.children, group)); }

    trackedChild(group: uint32, index: uint32): Place {
        return this.at(rowAt(rowAt(this.children, group), index));
    }
}
