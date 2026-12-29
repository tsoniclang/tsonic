import { IdList } from "../../base/identity/list.js";
import type { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import { compareScalars } from "../../base/text/text-order.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, Error, type int32, invalidRange, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import { RecordNames } from "../domains/steps.js";
import { ownedPassing, type PassingMode, type TypeId, type TypeList, type TypeRow } from "./type-rows.js";

export class FieldNames {
    private rows: List<string>;
    private modes: List<PassingMode>;

    constructor() {
        this.rows = createList<string>();
        this.modes = createList<PassingMode>();
    }

    append(this: mut<FieldNames>, name: string): void {
        this.field(name, ownedPassing);
    }

    field(this: mut<FieldNames>, name: string, mode: PassingMode): void {
        appendRow(this.rows, name);
        appendRow(this.modes, mode);
    }

    access(position: uint32): PassingMode {
        return rowAt(this.modes, position);
    }
    count(): uint32 {
        return rowCount(this.rows);
    }
    at(position: uint32): borrow<string, this> {
        return rowAt(this.rows, position);
    }
    compare(left: uint32, right: uint32): int32 {
        return compareScalars(this.at(left), this.at(right));
    }
}

// The fields of a record in the order in which somebody has written them.
export class RecordFields {
    names: FieldNames;
    private types: TypeList;

    constructor() {
        this.names = new FieldNames();
        this.types = new IdList<TypeRow>();
    }

    append(this: mut<RecordFields>, name: string, type: TypeId): void {
        this.part(name, type, ownedPassing);
    }

    part(this: mut<RecordFields>, name: string, type: TypeId, mode: PassingMode): void {
        this.names.field(name, mode);
        this.types.append(type);
    }

    count(): uint32 {
        return this.names.count();
    }
    type(position: uint32): TypeId {
        return this.types.at(position);
    }
}

// The sets of names of all record types. The position of a field is that of its name among the names of its set.
export class Records {
    private texts: TextIndex;
    private slots: Uint32Vector;
    private keys: PairIndex;
    private modes: List<PassingMode>;
    // A set is the run of its names in their order.
    private runs: PairIndex;
    private starts: PairIndex;
    private places: PairIndex;
    // The set that each row belongs to.
    private sets: List<RecordNames>;

    constructor() {
        this.keys = new PairIndex();
        this.modes = createList<PassingMode>();
        this.texts = new TextIndex(0xffff_ffff);
        this.slots = new Uint32Vector(0xffff_ffff);
        this.runs = new PairIndex();
        this.starts = new PairIndex();
        this.places = new PairIndex();
        this.sets = createList<RecordNames>();
    }

    // `order` sorts the fields by their names.
    names(this: mut<Records>, fields: FieldNames, order: OrderedPositions): RecordNames {
        const count = order.count();
        if (count === 0) {
            throw new Error("A record needs a field");
        }
        const start = this.slots.count();
        let set: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const text = this.texts.intern(fields.at(order.at(position)));
            if (text === null) {
                throw new Error("Too many names of fields");
            }
            if (position !== 0 && this.slots.at(start + position - 1) === text) {
                throw new Error("A record has a name twice");
            }
            this.slots.append(text);
            const next = this.runs.count() + 1;
            const access = fields.access(order.at(position));
            const mode: uint32 = access.owned() ? 0 : access.mutable() ? 2 : 1;
            const key = this.keys.count();
            const token = this.keys.insert(text, mode, key) ?? key;
            set = this.runs.insert(set, token, next) ?? next;
        }
        const known = this.starts.insert(set, 0, start);
        if (known !== null) {
            this.slots.truncate(start);
            return new RecordNames(set, known, count);
        }
        const names = new RecordNames(set, start, count);
        for (let position: uint32 = 0; position < count; position += 1) {
            this.places.insert(set, this.slots.at(start + position), position);
            appendRow(this.sets, names);
            appendRow(this.modes, fields.access(order.at(position)));
        }
        return names;
    }

    owner(row: uint32): borrow<RecordNames, this> {
        return rowAt(this.sets, row);
    }

    access(names: RecordNames, position: uint32): PassingMode {
        if (position >= names.count) {
            invalidRange("Invalid field of a record");
        }
        return rowAt(this.modes, names.start + position);
    }

    name(names: RecordNames, position: uint32): string {
        if (position >= names.count) {
            invalidRange("Invalid field of a record");
        }
        return this.texts.key(this.slots.at(names.start + position));
    }

    position(names: RecordNames, name: string): uint32 | null {
        const text = this.texts.lookup(name);
        return text === null ? null : this.places.lookup(names.set, text);
    }
}
