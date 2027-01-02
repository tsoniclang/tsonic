import type { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { invalidRange, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import {
    Input,
    Passing,
    TypeRange,
    type ParameterList,
    type PassingMode,
    type Signature,
    type TypeId,
    type TypeList,
    type TypeRow,
} from "./type-rows.js";

// A prefix identifies an ordered sequence, independently of the type that uses
// it. Overload domains ignore passing modes. Callable identity includes them.
export class Sequences {
    private prefixes: PairIndex;
    private slots: TypeList;
    private modes: List<PassingMode>;
    private mutableInputs: PairIndex;
    private ownedInputs: PairIndex;
    private signatures: PairIndex;

    constructor() {
        this.prefixes = new PairIndex();
        this.slots = new IdList<TypeRow>();
        this.modes = createList<PassingMode>();
        this.mutableInputs = new PairIndex();
        this.ownedInputs = new PairIndex();
        this.signatures = new PairIndex();
    }

    extend(this: mut<Sequences>, prefix: uint32, type: TypeId): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, type.position, next) ?? next;
    }

    /** The sequence of `extend` if it exists. Adds none. */
    known(prefix: uint32, type: TypeId): uint32 | null {
        return this.prefixes.lookup(prefix, type.position);
    }

    intern(this: mut<Sequences>, items: TypeList): uint32 {
        let prefix: uint32 = 0;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            prefix = this.extend(prefix, items.at(position));
        }
        return prefix;
    }

    retain(this: mut<Sequences>, rows: Arena<TypeRow>, domain: uint32, items: TypeList): TypeRange {
        const start = this.slots.count();
        let open = false;
        let patterned = false;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            const type = items.at(position);
            const row = rows.at(type);
            this.slots.append(type);
            if (row.open) {
                open = true;
            }
            if (row.patterned) {
                patterned = true;
            }
        }
        return new TypeRange(domain, start, items.count(), open, patterned);
    }

    argument(range: TypeRange, slot: uint32): TypeId {
        if (slot >= range.count) {
            invalidRange("Invalid type argument");
        }
        return this.slots.at(range.start + slot);
    }

    knownInputs(domain: uint32, signature: Signature): uint32 | null {
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < signature.inputs.count; slot += 1) {
            const mode = rowAt(this.modes, signature.passing.start + slot);
            if (mode.read()) {
                continue;
            }
            const next = mode.mutable()
                ? this.mutableInputs.lookup(prefix, slot)
                : this.ownedInputs.lookup(prefix, slot);
            if (next === null) {
                return null;
            }
            prefix = next;
        }
        return this.signatures.lookup(domain, prefix);
    }

    inputs(this: mut<Sequences>, domain: uint32, parameters: ParameterList): uint32 {
        let prefix: uint32 = 0;
        for (let slot: uint32 = 0; slot < parameters.types().count(); slot += 1) {
            const mode = parameters.access(slot);
            if (mode.read()) {
                continue;
            }
            const next = this.mutableInputs.count() + this.ownedInputs.count() + 1;
            const prior = mode.mutable()
                ? this.mutableInputs.insert(prefix, slot, next)
                : this.ownedInputs.insert(prefix, slot, next);
            prefix = prior ?? next;
        }
        const key = this.signatures.count();
        return this.signatures.insert(domain, prefix, key) ?? key;
    }

    passing(this: mut<Sequences>, parameters: ParameterList): Passing {
        const start = rowCount(this.modes);
        let mutable = false;
        let ownedInput = false;
        for (let slot: uint32 = 0; slot < parameters.types().count(); slot += 1) {
            const mode = parameters.access(slot);
            if (mode.mutable()) {
                mutable = true;
            }
            if (mode.owned()) {
                ownedInput = true;
            }
            appendRow(this.modes, mode);
        }
        return new Passing(start, mutable, ownedInput);
    }

    input(signature: Signature, position: uint32): Input {
        const type = this.argument(signature.inputs, position);
        return new Input(type, rowAt(this.modes, signature.passing.start + position));
    }
}
