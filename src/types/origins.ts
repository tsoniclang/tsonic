import type { OriginShape, ResultAccess } from "../platform/vocabulary.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { DeclarationId } from "../names/declaration.js";
import { IdList } from "../base/id-list.js";
import { move, Error, invalidRange, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { type LoanStep, RecordSites, type StepId, type StepList } from "./steps.js";

class OriginExtent implements ImplicitlyCopyable {
    readonly label: OriginShape;

    constructor(label: OriginShape) { this.label = label; }
    same(other: OriginExtent): boolean { return this.label === other.label; }
    leaf(): boolean { return this.same(leafOrigin); }
    common(): boolean { return this.same(commonOrigin); }
    subtree(): boolean { return this.same(subtreeOrigin); }
}

export const leafOrigin = new OriginExtent("Leaf");
export const commonOrigin = new OriginExtent("Common");
export const subtreeOrigin = new OriginExtent("Subtree");

class ResultMode implements ImplicitlyCopyable {
    readonly label: ResultAccess;

    constructor(label: ResultAccess) { this.label = label; }
    same(other: ResultMode): boolean { return this.label === other.label; }
    value(): boolean { return this.same(valueMode); }
    read(): boolean { return this.same(readMode); }
    mutable(): boolean { return this.same(mutableMode); }
}

export const valueMode = new ResultMode("Value");
export const readMode = new ResultMode("Read");
export const mutableMode = new ResultMode("Mut");
export type { OriginExtent, ResultMode };

export class Provider implements ImplicitlyCopyable {
    readonly parameter: uint32 | null;
    readonly carried: boolean;
    readonly inputDepth: uint32 | null;

    constructor(parameter: uint32 | null, carried: boolean, inputDepth: uint32 | null) {
        this.parameter = parameter;
        this.carried = carried;
        this.inputDepth = inputDepth;
    }
}

function samePlace(left: uint32 | null, right: uint32 | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

class Origin implements ImplicitlyCopyable {
    readonly offset: uint32;
    private readonly width: uint32;
    readonly parameter: uint32 | null;

    readonly access: ResultMode;
    readonly carried: boolean;
    readonly shape: OriginExtent;
    readonly inputDepth: uint32 | null;

    constructor(offset: uint32, width: uint32, source: Provider, access: ResultMode, shape: OriginExtent) {
        this.inputDepth = source.inputDepth;
        this.shape = shape;
        this.access = access;
        this.carried = source.carried;
        this.offset = offset;
        this.width = width;
        this.parameter = source.parameter;
    }

    fieldCount(): uint32 { return this.width; }

    // Everything except for the fields, of which each side has its own.
    agrees(other: Origin): boolean {
        return samePlace(this.parameter, other.parameter) && samePlace(this.inputDepth, other.inputDepth)
            && this.carried === other.carried && this.shape.same(other.shape) && this.access.same(other.access)
            && this.width === other.width;
    }
}

export type ResultBindingId = Id<ResultBinding>;

export class ResultBinding {
    readonly access: ResultMode;
    private origins: List<Origin>;
    private projectable: boolean;
    private fields: StepList | null;

    constructor(access: ResultMode) {
        this.access = access;
        this.origins = createList<Origin>();
        this.projectable = false;
        this.fields = null;
    }

    needsProjection(): boolean { return this.projectable && this.access.value(); }

    append(this: mut<ResultBinding>, first: uint32, path: StepList, source: Provider,
        access: ResultMode, shape: OriginExtent): void {
        if (shape.subtree() || shape.common()) this.projectable = true;
        const width = path.count();
        let offset: uint32 = 0;
        if (width !== 0) {
            if (first === this.count()) {
                if (this.fields === null) this.fields = new IdList<LoanStep>();
                offset = this.fields.count();
                for (let step: uint32 = 0; step < width; step += 1) this.fields.append(path.at(step));
            } else offset = this.at(first).offset;
        }
        appendRow(this.origins, new Origin(offset, width, source, access, shape));
    }

    field(position: uint32, depth: uint32): StepId {
        const origin = this.at(position);
        if (this.fields === null || depth >= origin.fieldCount()) invalidRange("Invalid origin field");
        return this.fields.at(origin.offset + depth);
    }

    count(): uint32 { return rowCount(this.origins); }
    at(position: owned<uint32>): borrow<Origin> { return rowAt(this.origins, position); }
}

export class ResultBindings {
    private prefixes: PairIndex;
    private terminals: PairIndex;
    private records: Arena<ResultBinding>;
    readonly owned: ResultBindingId;

    constructor() {
        this.prefixes = new PairIndex();
        this.terminals = new PairIndex();
        this.records = new Arena<ResultBinding>();
        this.owned = this.records.add(new ResultBinding(valueMode));
    }

    at(id: owned<ResultBindingId>): borrow<ResultBinding> {
        return this.records.at(id);
    }

    private extend(this: mut<ResultBindings>, prefix: uint32, token: uint32): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, token, next) ?? next;
    }

    intern(this: mut<ResultBindings>, binding: owned<ResultBinding>): ResultBindingId {
        const access = binding.access;
        if (binding.count() === 0) {
            if (!access.value()) throw new Error("Loan without origin");
            return this.owned;
        }
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < binding.count(); slot += 1) {
            const origin = binding.at(slot);
            prefix = this.extend(prefix, origin.carried ? 1 : 0);
            prefix = this.extend(prefix, origin.shape.common() ? 1 : 0);
            prefix = this.extend(prefix, origin.shape.subtree() ? 1 : 0);
            prefix = this.extend(prefix, origin.access.read() ? 1 : 0);
            prefix = this.extend(prefix, origin.access.mutable() ? 1 : 0);
            prefix = this.extend(prefix, origin.inputDepth === null ? 0 : origin.inputDepth + 1);
            prefix = this.extend(prefix, origin.fieldCount());
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
                prefix = this.extend(prefix, binding.field(slot, step).position);
            }
            prefix = this.extend(prefix, origin.parameter === null ? 0 : origin.parameter + 1);
        }
        prefix = this.extend(prefix, access.read() ? 1 : 0);
        const known = this.terminals.insert(prefix, access.mutable() ? 1 : 0, this.records.count());
        if (known !== null) return new Id<ResultBinding>(known);
        return this.records.add(move(binding));
    }
}

// The signature pass records steps, never trial-local type IDs.
// A slot is a class parameter whose eventual type supplies the suffix.
export class LoanPath {
    readonly fields: StepList;
    access: ResultMode;
    shape: OriginExtent;
    readonly slot: uint32 | null;

    constructor(fields: owned<StepList>, access: ResultMode, shape: OriginExtent, slot: uint32 | null) {
        this.fields = move(fields);
        this.slot = slot;
        this.shape = shape;
        this.access = access;
    }

    merge(this: mut<LoanPath>, fields: StepList, access: ResultMode): boolean {
        if (this.fields.count() !== fields.count()) return false;
        for (let i: uint32 = 0; i < fields.count(); i += 1) {
            if (this.fields.at(i).position !== fields.at(i).position) return false;
        }
        if (access.mutable() || (access.read() && this.access.value())) {
            this.access = access;
            this.shape = commonOrigin;
        }
        return true;
    }
}

export class OriginLayouts {
    // Applied receiver and field declaration -> actual field type.
    components: PairIndex;
    sites: RecordSites;
    private emptyClasses: PairIndex;
    private parents: PairIndex;
    private classes: PairIndex;
    private paths: List<List<LoanPath>>;
    private prefixes: PairIndex;
    private targets: PairIndex;

    constructor() {
        this.components = new PairIndex();
        this.sites = new RecordSites();
        this.emptyClasses = new PairIndex();
        this.parents = new PairIndex();
        this.classes = new PairIndex();
        this.paths = createList<List<LoanPath>>();
        this.prefixes = new PairIndex();
        this.targets = new PairIndex();
    }

    empty(owner: DeclarationId): boolean { return this.emptyClasses.lookup(owner.position, 0) !== null; }

    markEmpty(this: mut<OriginLayouts>, owner: DeclarationId): void {
        this.emptyClasses.insert(owner.position, 0, 0);
    }

    field(this: mut<OriginLayouts>, field: DeclarationId, owner: DeclarationId): void {
        this.parents.insert(field.position, 0, owner.position);
    }

    belongs(field: DeclarationId, owner: DeclarationId): boolean {
        const parent = this.parents.lookup(field.position, 0);
        return parent !== null && parent === owner.position;
    }

    record(this: mut<OriginLayouts>, owner: DeclarationId, paths: owned<List<LoanPath>>): void {
        for (let i: uint32 = 0; i < rowCount(paths); i += 1) {
            const path = rowAt(paths, i);
            const slot = path.slot;
            if (slot === null) continue;
            let prefix: uint32 = 0;
            for (let depth: uint32 = 0; depth < path.fields.count(); depth += 1) {
                const next = this.prefixes.count() + 1;
                prefix = this.prefixes.insert(prefix, path.fields.at(depth).position, next) ?? next;
            }
            this.targets.insert(owner.position, prefix, slot);
        }
        this.classes.insert(owner.position, 0, rowCount(this.paths));
        appendRow(this.paths, move(paths));
    }

    prefix(prefix: uint32, field: StepId): uint32 | null {
        return this.prefixes.lookup(prefix, field.position);
    }

    target(owner: DeclarationId, prefix: uint32): uint32 | null {
        return this.targets.lookup(owner.position, prefix);
    }

    pathCount(owner: DeclarationId): uint32 | null {
        const index = this.classes.lookup(owner.position, 0);
        return index === null ? null : rowCount(rowAt(this.paths, index));
    }

    path(owner: owned<DeclarationId>, position: owned<uint32>): borrow<LoanPath> {
        const index = this.classes.lookup(owner.position, 0);
        if (index === null) invalidRange("Missing class layout");
        return rowAt(rowAt(this.paths, index), position);
    }
}
