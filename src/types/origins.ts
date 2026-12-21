import { type DeclarationList } from "../model/id-lists.js";
import type { DeclarationId } from "../model/ids.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export type OriginShape = "Leaf" | "Subtree" | "Common";
export type ResultAccess = "Read" | "Mut" | "Value";

export class Origin {
    private readonly path: DeclarationList;
    readonly parameter: uint32 | null;

    readonly access: ResultAccess;
    readonly carried: boolean;
    readonly shape: OriginShape;
    readonly inputDepth: uint32 | null;

    constructor(path: DeclarationList, parameter: uint32 | null, access: ResultAccess, carried: boolean, shape: OriginShape,
        inputDepth: uint32 | null) {
        this.inputDepth = inputDepth;
        this.shape = shape;
        this.access = access;
        this.carried = carried;
        this.path = path;
        this.parameter = parameter;
    }

    fieldCount(): uint32 { return this.path.count(); }
    field(position: uint32): DeclarationId { return this.path.at(position); }
}

export class ResultBinding {
    readonly access: ResultAccess;
    readonly index: uint32;
    private readonly origins: List<Origin>;

    constructor(access: ResultAccess, index: uint32, origins: List<Origin>) {
        this.access = access;
        this.index = index;
        this.origins = origins;
    }

    count(): uint32 { return rowCount(this.origins); }
    at(position: uint32): Origin { return rowAt(this.origins, position); }
}

export class ResultBindings {
    private readonly prefixes: PairIndex;
    private readonly terminals: PairIndex;
    private records: List<ResultBinding>;
    readonly owned: ResultBinding;

    constructor() {
        this.prefixes = new PairIndex();
        this.terminals = new PairIndex();
        this.records = createList<ResultBinding>();
        this.owned = new ResultBinding("Value", 0, createList<Origin>());
    }

    private extend(this: mut<ResultBindings>, prefix: uint32, token: uint32): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, token, next) ?? next;
    }

    intern(this: mut<ResultBindings>, access: ResultAccess, origins: List<Origin>): ResultBinding {
        if (rowCount(origins) === 0) {
            if (access !== "Value") throw new Error("Loan without origin");
            return this.owned;
        }
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < rowCount(origins); slot += 1) {
            const origin = rowAt(origins, slot);
            prefix = this.extend(prefix, origin.carried ? 1 : 0);
            prefix = this.extend(prefix, origin.shape === "Leaf" ? 0 : origin.shape === "Common" ? 1 : 2);
            prefix = this.extend(prefix, origin.access === "Read" ? 1 : origin.access === "Mut" ? 2 : 0);
            prefix = this.extend(prefix, origin.inputDepth === null ? 0 : origin.inputDepth + 1);
            prefix = this.extend(prefix, origin.fieldCount());
            for (let step: uint32 = 0; step < origin.fieldCount(); step += 1) {
                prefix = this.extend(prefix, origin.field(step).index());
            }
            prefix = this.extend(prefix, origin.parameter === null ? 0 : origin.parameter + 1);
        }
        const mode = access === "Value" ? 0 : access === "Read" ? 1 : 2;
        const position = rowCount(this.records);
        const previous = this.terminals.insert(prefix, mode, position);
        if (previous !== null) return rowAt(this.records, previous);
        const binding = new ResultBinding(access, position + 1, origins);
        appendRow(this.records, binding);
        return binding;
    }
}
