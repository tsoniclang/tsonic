import { DeclarationList } from "../model/id-lists.js";
import type { DeclarationId } from "../model/ids.js";
import { Error, invalidRange, isUint32, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export type OriginShape = "Leaf" | "Subtree" | "Common";
export type ResultAccess = "Read" | "Mut" | "Value";

class Origin implements ImplicitlyCopyable {
    readonly offset: uint32;
    private readonly width: uint32;
    readonly parameter: uint32 | null;

    readonly access: ResultAccess;
    readonly carried: boolean;
    readonly shape: OriginShape;
    readonly inputDepth: uint32 | null;

    constructor(offset: uint32, width: uint32, parameter: uint32 | null, access: ResultAccess, carried: boolean,
        shape: OriginShape, inputDepth: uint32 | null) {
        this.inputDepth = inputDepth;
        this.shape = shape;
        this.access = access;
        this.carried = carried;
        this.offset = offset;
        this.width = width;
        this.parameter = parameter;
    }

    fieldCount(): uint32 { return this.width; }
}

export class ResultBindingId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid result binding ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 { return this.ordinal; }
}

export class ResultBinding {
    readonly access: ResultAccess;
    private origins: List<Origin>;
    private fields: DeclarationList | null;

    constructor(access: ResultAccess) {
        this.access = access;
        this.origins = createList<Origin>();
        this.fields = null;
    }

    append(this: mut<ResultBinding>, first: uint32, path: DeclarationList, parameter: uint32 | null,
        access: ResultAccess, carried: boolean, shape: OriginShape, inputDepth: uint32 | null): void {
        const width = path.count();
        let offset: uint32 = 0;
        if (width !== 0) {
            if (first === this.count()) {
                if (this.fields === null) this.fields = new DeclarationList();
                offset = this.fields.count();
                for (let step: uint32 = 0; step < width; step += 1) this.fields.append(path.at(step));
            } else offset = this.at(first).offset;
        }
        appendRow(this.origins, new Origin(offset, width, parameter, access, carried, shape, inputDepth));
    }

    field(position: uint32, depth: uint32): DeclarationId {
        const origin = this.at(position);
        if (this.fields === null || !isUint32(depth) || depth >= origin.fieldCount()) invalidRange("Invalid origin field");
        return this.fields.at(origin.offset + depth);
    }

    count(): uint32 { return rowCount(this.origins); }
    at(position: owned<uint32>): borrow<Origin> { return rowAt(this.origins, position); }
}

export class ResultBindings {
    private prefixes: PairIndex;
    private terminals: PairIndex;
    private records: List<ResultBinding>;
    readonly owned: ResultBindingId;

    constructor() {
        this.prefixes = new PairIndex();
        this.terminals = new PairIndex();
        this.records = createList<ResultBinding>();
        this.owned = new ResultBindingId(0);
        appendRow(this.records, new ResultBinding("Value"));
    }

    at(id: owned<ResultBindingId>): borrow<ResultBinding> {
        return rowAt(this.records, id.index());
    }

    private extend(this: mut<ResultBindings>, prefix: uint32, token: uint32): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, token, next) ?? next;
    }

    intern(this: mut<ResultBindings>, binding: owned<ResultBinding>): ResultBindingId {
        const access = binding.access;
        if (binding.count() === 0) {
            if (access !== "Value") throw new Error("Loan without origin");
            return this.owned;
        }
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < binding.count(); slot += 1) {
            const origin = binding.at(slot);
            prefix = this.extend(prefix, origin.carried ? 1 : 0);
            prefix = this.extend(prefix, origin.shape === "Leaf" ? 0 : origin.shape === "Common" ? 1 : 2);
            prefix = this.extend(prefix, origin.access === "Read" ? 1 : origin.access === "Mut" ? 2 : 0);
            prefix = this.extend(prefix, origin.inputDepth === null ? 0 : origin.inputDepth + 1);
            prefix = this.extend(prefix, origin.fieldCount());
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
                prefix = this.extend(prefix, binding.field(slot, step).index());
            }
            prefix = this.extend(prefix, origin.parameter === null ? 0 : origin.parameter + 1);
        }
        const mode = access === "Value" ? 0 : access === "Read" ? 1 : 2;
        const position = rowCount(this.records);
        const previous = this.terminals.insert(prefix, mode, position);
        if (previous !== null) return new ResultBindingId(previous);
        appendRow(this.records, binding);
        return new ResultBindingId(position);
    }
}
