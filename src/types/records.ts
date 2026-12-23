import { IdList } from "../base/id-list.js";
import type { OrderedPositions } from "../base/order.js";
import { PairIndex } from "../base/pair-index.js";
import { TextIndex } from "../base/text-index.js";
import { compareScalars } from "../base/text-order.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Error, type int32, invalidRange, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { RecordNames, type TypeId, type TypeList, type TypeRow } from "./type-rows.js";

// The fields of a record in the order in which somebody has written them.
export class RecordFields {
    private names: List<string>;
    private types: TypeList;

    constructor() {
        this.names = createList<string>();
        this.types = new IdList<TypeRow>();
    }

    append(this: mut<RecordFields>, name: string, type: TypeId): void {
        appendRow(this.names, name);
        this.types.append(type);
    }

    count(): uint32 { return rowCount(this.names); }
    name(position: uint32): string { return rowAt(this.names, position); }
    type(position: uint32): TypeId { return this.types.at(position); }
    compare(left: uint32, right: uint32): int32 { return compareScalars(this.name(left), this.name(right)); }
}

// The sets of names of all record types. The position of a field is that of its name among the names of its set.
export class Records {
    private texts: TextIndex;
    private slots: Uint32Vector;
    // A set is the run of its names in their order.
    private runs: PairIndex;
    private starts: PairIndex;
    private places: PairIndex;

    constructor() {
        this.texts = new TextIndex(0xffff_ffff);
        this.slots = new Uint32Vector(0xffff_ffff);
        this.runs = new PairIndex();
        this.starts = new PairIndex();
        this.places = new PairIndex();
    }

    // `order` sorts the fields by their names.
    names(this: mut<Records>, fields: RecordFields, order: OrderedPositions): RecordNames {
        const count = order.count();
        if (count === 0) throw new Error("A record needs a field");
        const start = this.slots.count();
        let set: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            const text = this.texts.intern(fields.name(order.at(position)));
            if (text === null) throw new Error("Too many names of fields");
            if (position !== 0 && this.slots.at(start + position - 1) === text) throw new Error("A record has a name twice");
            this.slots.append(text);
            const next = this.runs.count() + 1;
            set = this.runs.insert(set, text, next) ?? next;
        }
        const known = this.starts.insert(set, 0, start);
        if (known !== null) {
            this.slots.truncate(start);
            return new RecordNames(set, known, count);
        }
        for (let position: uint32 = 0; position < count; position += 1) this.places.insert(set, this.slots.at(start + position), position);
        return new RecordNames(set, start, count);
    }

    name(names: RecordNames, position: uint32): string {
        if (position >= names.count) invalidRange("Invalid field of a record");
        return this.texts.key(this.slots.at(names.start + position));
    }

    position(names: RecordNames, name: string): uint32 | null {
        const text = this.texts.lookup(name);
        return text === null ? null : this.places.lookup(names.set, text);
    }
}
