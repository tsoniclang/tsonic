import type { OriginShape, ResultAccess } from "../../platform/vocabulary.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { IdList } from "../../base/identity/list.js";
import {
    move,
    Error,
    invalidRange,
    type ImplicitlyCopyable,
    type borrow,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type LoanStep, RecordSites, type StepId, type StepList } from "../domains/steps.js";

class OriginExtent implements ImplicitlyCopyable {
    readonly label: OriginShape;

    constructor(label: OriginShape) {
        this.label = label;
    }
    same(other: OriginExtent): boolean {
        return this.label === other.label;
    }
    leaf(): boolean {
        return this.same(leafOrigin);
    }
    common(): boolean {
        return this.same(commonOrigin);
    }
    subtree(): boolean {
        return this.same(subtreeOrigin);
    }
}

export const leafOrigin = new OriginExtent("Leaf");
export const commonOrigin = new OriginExtent("Common");
export const subtreeOrigin = new OriginExtent("Subtree");

class ResultMode implements ImplicitlyCopyable {
    readonly label: ResultAccess;

    constructor(label: ResultAccess) {
        this.label = label;
    }
    same(other: ResultMode): boolean {
        return this.label === other.label;
    }
    value(): boolean {
        return this.same(valueMode);
    }
    read(): boolean {
        return this.same(readMode);
    }
    mutable(): boolean {
        return this.same(mutableMode);
    }
}

export const valueMode = new ResultMode("Value");
export const readMode = new ResultMode("Read");
export const mutableMode = new ResultMode("Mut");
export type { OriginExtent, ResultMode };

export class Provider implements ImplicitlyCopyable {
    readonly parameter: uint32 | null;
    readonly carried: boolean;
    readonly inputDepth: uint32 | null;
    readonly stored: StepId | null;

    constructor(parameter: uint32 | null, carried: boolean, inputDepth: uint32 | null, stored: StepId | null) {
        this.stored = stored;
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
    readonly stored: StepId | null;

    constructor(offset: uint32, width: uint32, source: Provider, access: ResultMode, shape: OriginExtent) {
        this.stored = source.stored;
        this.inputDepth = source.inputDepth;
        this.shape = shape;
        this.access = access;
        this.carried = source.carried;
        this.offset = offset;
        this.width = width;
        this.parameter = source.parameter;
    }

    fieldCount(): uint32 {
        return this.width;
    }

    // Everything except for the fields, of which each side has its own.
    agrees(other: Origin): boolean {
        if (!samePlace(this.parameter, other.parameter)) {
            return false;
        }
        const stored = this.stored;
        const field = other.stored;
        if (stored === null ? field !== null : field === null || !stored.same(field)) {
            return false;
        }
        return (
            samePlace(this.inputDepth, other.inputDepth) &&
            this.carried === other.carried &&
            this.shape.same(other.shape) &&
            this.access.same(other.access) &&
            this.width === other.width
        );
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

    namesInput(receiver: boolean, position: uint32): boolean {
        const offset: uint32 = receiver ? 1 : 0;
        for (let row: uint32 = 0; row < this.count(); row += 1) {
            const parameter = this.at(row).parameter;
            const input: uint32 = parameter === null ? 0 : parameter + offset;
            if (input === position) {
                return true;
            }
        }
        return false;
    }

    needsProjection(): boolean {
        return this.projectable && this.access.value();
    }

    append(
        this: mut<ResultBinding>,
        first: uint32,
        path: StepList,
        source: Provider,
        access: ResultMode,
        shape: OriginExtent,
    ): void {
        if (shape.subtree() || shape.common()) {
            this.projectable = true;
        }
        const width = path.count();
        let offset: uint32 = 0;
        if (width !== 0) {
            if (first === this.count()) {
                if (this.fields === null) {
                    this.fields = new IdList<LoanStep>();
                }
                offset = this.fields.count();
                for (let step: uint32 = 0; step < width; step += 1) {
                    this.fields.append(path.at(step));
                }
            } else {
                offset = this.at(first).offset;
            }
        }
        appendRow(this.origins, new Origin(offset, width, source, access, shape));
    }

    field(position: uint32, depth: uint32): StepId {
        const origin = this.at(position);
        if (this.fields === null || depth >= origin.fieldCount()) {
            invalidRange("Invalid origin field");
        }
        return this.fields.at(origin.offset + depth);
    }

    count(): uint32 {
        return rowCount(this.origins);
    }
    at(position: owned<uint32>): borrow<Origin> {
        return rowAt(this.origins, position);
    }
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

    has(id: ResultBindingId): boolean {
        return id.position < this.records.count();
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
            if (!access.value()) {
                throw new Error("Loan without origin");
            }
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
            const stored = origin.stored;
            prefix = this.extend(prefix, stored === null ? 0 : stored.position + 1);
            prefix = this.extend(prefix, origin.inputDepth === null ? 0 : origin.inputDepth + 1);
            prefix = this.extend(prefix, origin.fieldCount());
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
                prefix = this.extend(prefix, binding.field(slot, step).position);
            }
            prefix = this.extend(prefix, origin.parameter === null ? 0 : origin.parameter + 1);
        }
        prefix = this.extend(prefix, access.read() ? 1 : 0);
        const known = this.terminals.insert(prefix, access.mutable() ? 1 : 0, this.records.count());
        if (known !== null) {
            return new Id<ResultBinding>(known);
        }
        return this.records.add(move(binding));
    }
}

// The signature pass records steps, never trial-local type IDs.
// A slot is a class parameter whose eventual type supplies the suffix. The path is opaque if the values of that type stand in
// a container at its end, and not there themselves.
export class LoanPath {
    readonly fields: StepList;
    access: ResultMode;
    shape: OriginExtent;
    readonly slot: uint32 | null;
    readonly opaque: boolean;

    constructor(
        fields: owned<StepList>,
        access: ResultMode,
        shape: OriginExtent,
        slot: uint32 | null,
        opaque: boolean,
    ) {
        this.fields = move(fields);
        this.opaque = opaque;
        this.slot = slot;
        this.shape = shape;
        this.access = access;
    }

    // A certain loan makes the common path certain.
    merge(this: mut<LoanPath>, fields: StepList, access: ResultMode, shape: OriginExtent): boolean {
        if (this.fields.count() !== fields.count()) {
            return false;
        }
        for (let i: uint32 = 0; i < fields.count(); i += 1) {
            if (this.fields.at(i).position !== fields.at(i).position) {
                return false;
            }
        }
        if (!shape.subtree()) {
            this.shape = commonOrigin;
        }
        this.access = strongest(this.access, access);
        return true;
    }
}

export function strongest(left: ResultMode, right: ResultMode): ResultMode {
    return right.mutable() || left.value() ? right : left;
}

const anyRow: uint32 = 0;
const loanRow: uint32 = 1;
const readRow: uint32 = 2;
const mutableRow: uint32 = 3;
const appliedRow: uint32 = 4;
const firstParameter: uint32 = 5;

// What a value of a class or an alias can have inside, at whatever depth.
export class LoanContents {
    private rows: PairIndex;

    constructor() {
        this.rows = new PairIndex();
    }

    private has(owner: DeclarationId, row: uint32): boolean {
        return this.rows.lookup(owner.position, row) !== null;
    }
    private add(this: mut<LoanContents>, owner: DeclarationId, row: uint32): boolean {
        this.rows.insert(owner.position, anyRow, 0);
        return this.rows.insert(owner.position, row, 0) === null;
    }

    // Each of these says whether that is new.
    addLoan(this: mut<LoanContents>, owner: DeclarationId, access: ResultMode): boolean {
        const first = this.add(owner, loanRow);
        if (access.value()) {
            return first;
        }
        return this.add(owner, access.mutable() ? mutableRow : readRow) || first;
    }

    addApplied(this: mut<LoanContents>, owner: DeclarationId): boolean {
        return this.add(owner, appliedRow);
    }
    // Direct native storage is seeded before the first propagation through fields.
    addParameter(this: mut<LoanContents>, owner: DeclarationId, slot: uint32, hidden: boolean): boolean {
        this.rows.insert(owner.position, anyRow, 0);
        return this.rows.insert(owner.position, firstParameter + slot, hidden ? 1 : 0) === null;
    }
    hidden(owner: DeclarationId, slot: uint32): boolean {
        return (this.rows.lookup(owner.position, firstParameter + slot) ?? 0) === 1;
    }

    none(owner: DeclarationId): boolean {
        return !this.has(owner, anyRow);
    }

    // The strongest access of a loan that every use can have, or null if there is none.
    loan(owner: DeclarationId): ResultMode | null {
        if (!this.has(owner, loanRow)) {
            return null;
        }
        return this.has(owner, mutableRow) ? mutableMode : this.has(owner, readRow) ? readMode : valueMode;
    }

    // A type like `F<T>`, about which only the applied type says something.
    applied(owner: DeclarationId): boolean {
        return this.has(owner, appliedRow);
    }
    parameter(owner: DeclarationId, slot: uint32): boolean {
        return this.has(owner, firstParameter + slot);
    }
}

export class OriginLayouts {
    // Applied receiver and field declaration -> actual field type.
    components: PairIndex;
    sites: RecordSites;
    contents: LoanContents;
    // The type parameters whose values never have a loan inside.
    private withoutLoans: PairIndex;
    private parents: PairIndex;
    private classes: PairIndex;
    private paths: List<List<LoanPath>>;
    private prefixes: PairIndex;
    private targets: PairIndex;
    // The written default of a type parameter, by the parameter. One that needs itself is not here.
    private defaults: PairIndex;
    // The names of a text of `code` that stand for closed types, with the paths of these types.
    private closings: PairIndex;
    private closed: List<List<LoanPath>>;

    constructor() {
        this.components = new PairIndex();
        this.sites = new RecordSites();
        this.contents = new LoanContents();
        this.withoutLoans = new PairIndex();
        this.parents = new PairIndex();
        this.classes = new PairIndex();
        this.paths = createList<List<LoanPath>>();
        this.prefixes = new PairIndex();
        this.targets = new PairIndex();
        this.defaults = new PairIndex();
        this.closings = new PairIndex();
        this.closed = createList<List<LoanPath>>();
    }

    declareDefault(this: mut<OriginLayouts>, binder: NodeId, node: NodeId): void {
        this.defaults.insert(binder.position, 0, node.position);
    }
    defaultNode(binder: NodeId): NodeId | null {
        const position = this.defaults.lookup(binder.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    // The paths of the closed type that a name, or its application, stands for.
    close(this: mut<OriginLayouts>, node: NodeId, paths: owned<List<LoanPath>>): void {
        if (this.closings.insert(node.position, 0, rowCount(this.closed)) !== null) {
            throw new Error("Repeated closed type");
        }
        appendRow(this.closed, move(paths));
    }

    // Forgets the paths of these nodes. A trial has closed them last.
    reopen(this: mut<OriginLayouts>, start: uint32, end: uint32): void {
        while (this.closings.count() !== 0) {
            const node = this.closings.leftAt(this.closings.count() - 1);
            if (node < start || node >= end) {
                return;
            }
            this.closings.pop();
            popRow(this.closed);
        }
    }

    closing(node: NodeId): uint32 | null {
        return this.closings.lookup(node.position, 0);
    }
    closedCount(index: uint32): uint32 {
        return rowCount(rowAt(this.closed, index));
    }
    closedPath(index: owned<uint32>, position: owned<uint32>): borrow<LoanPath> {
        return rowAt(rowAt(this.closed, index), position);
    }

    empty(owner: DeclarationId): boolean {
        return this.contents.none(owner);
    }

    declareLoanless(this: mut<OriginLayouts>, owner: DeclarationId, slot: uint32): void {
        this.withoutLoans.insert(owner.position, slot, 0);
    }
    loanless(owner: DeclarationId, slot: uint32): boolean {
        return this.withoutLoans.lookup(owner.position, slot) !== null;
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
            // Below a container the value of the parameter is not at the end of the path.
            if (slot === null || path.opaque) {
                continue;
            }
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
        if (index === null) {
            invalidRange("Missing class layout");
        }
        return rowAt(rowAt(this.paths, index), position);
    }
}
