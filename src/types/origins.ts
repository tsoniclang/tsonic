import { IdList } from "../base/id-list.js";
import { type DeclarationList } from "../base/id-lists.js";
import { type DeclarationId, type DeclarationDomain } from "../base/ids.js";
import { move, Error, invalidRange, isUint32, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";

class OriginExtent implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown origin extent");
        this.code = code;
    }

    index(): uint32 { return this.code; }
    leaf(): boolean { return this.code === 0; }
    common(): boolean { return this.code === 1; }
    subtree(): boolean { return this.code === 2; }
}

export const leafOrigin = new OriginExtent(0);
export const commonOrigin = new OriginExtent(1);
export const subtreeOrigin = new OriginExtent(2);

class ResultMode implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown result mode");
        this.code = code;
    }

    index(): uint32 { return this.code; }
    value(): boolean { return this.code === 0; }
    read(): boolean { return this.code === 1; }
    mutable(): boolean { return this.code === 2; }
    same(other: ResultMode): boolean { return this.code === other.code; }
}

export const valueMode = new ResultMode(0);
export const readMode = new ResultMode(1);
export const mutableMode = new ResultMode(2);
export type { OriginExtent, ResultMode };

class Origin implements ImplicitlyCopyable {
    readonly offset: uint32;
    private readonly width: uint32;
    readonly parameter: uint32 | null;

    readonly access: ResultMode;
    readonly carried: boolean;
    readonly shape: OriginExtent;
    readonly inputDepth: uint32 | null;

    constructor(offset: uint32, width: uint32, parameter: uint32 | null, access: ResultMode, carried: boolean,
        shape: OriginExtent, inputDepth: uint32 | null) {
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
    readonly access: ResultMode;
    private origins: List<Origin>;
    private fields: DeclarationList | null;

    constructor(access: ResultMode) {
        this.access = access;
        this.origins = createList<Origin>();
        this.fields = null;
    }

    append(this: mut<ResultBinding>, first: uint32, path: DeclarationList, parameter: uint32 | null,
        access: ResultMode, carried: boolean, shape: OriginExtent, inputDepth: uint32 | null): void {
        const width = path.count();
        let offset: uint32 = 0;
        if (width !== 0) {
            if (first === this.count()) {
                if (this.fields === null) this.fields = new IdList<DeclarationDomain>();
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
        appendRow(this.records, new ResultBinding(valueMode));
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
            if (!access.value()) throw new Error("Loan without origin");
            return this.owned;
        }
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < binding.count(); slot += 1) {
            const origin = binding.at(slot);
            prefix = this.extend(prefix, origin.carried ? 1 : 0);
            prefix = this.extend(prefix, origin.shape.index());
            prefix = this.extend(prefix, origin.access.index());
            prefix = this.extend(prefix, origin.inputDepth === null ? 0 : origin.inputDepth + 1);
            prefix = this.extend(prefix, origin.fieldCount());
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
                prefix = this.extend(prefix, binding.field(slot, step).position);
            }
            prefix = this.extend(prefix, origin.parameter === null ? 0 : origin.parameter + 1);
        }
        const mode = access.index();
        const position = rowCount(this.records);
        const previous = this.terminals.insert(prefix, mode, position);
        if (previous !== null) return new ResultBindingId(previous);
        appendRow(this.records, move(binding));
        return new ResultBindingId(position);
    }
}
