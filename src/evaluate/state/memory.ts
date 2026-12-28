import { Id } from "../../base/identity/id.js";
import { OrderedPositions } from "../../base/order/order.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, replaceRow, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { CarrierKind } from "../../types/rows/carrier.js";
import { Entries } from "./entries.js";
import { type Cell, emptyCell, type ObjectId, type ObjectMark } from "./value.js";

// A machine allocation remains identifiable even after its owner retires it.
export class Allocation implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly kind: CarrierKind;
    readonly retired: boolean;

    constructor(type: TypeId, kind: CarrierKind, retired: boolean) {
        this.type = type;
        this.kind = kind;
        this.retired = retired;
    }
}

class Cells implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    readonly allocation: Allocation | null;

    constructor(first: uint32, count: uint32, allocation: Allocation | null) {
        this.allocation = allocation;
        this.first = first;
        this.count = count;
    }
}

// An array in which an element has a cell only after it was written.
class Filled implements ImplicitlyCopyable {
    readonly length: uint32;
    readonly zero: Cell;
    // The position in the list of last elements.
    readonly elements: uint32;

    constructor(length: uint32, zero: Cell, elements: uint32) {
        this.length = length;
        this.zero = zero;
        this.elements = elements;
    }
}

// A list. Its cells are where this row of `lists` says.
class Open implements ImplicitlyCopyable {
    readonly list: uint32;

    constructor(list: uint32) { this.list = list; }
}

class Element implements ImplicitlyCopyable {
    readonly position: uint32;
    // One more than the element that was written before, or zero.
    readonly before: uint32;

    constructor(position: uint32, before: uint32) {
        this.position = position;
        this.before = before;
    }
}

// The objects of one evaluation. Nothing is given back before the evaluation ends.
export class Memory {
    private objects: Table<ObjectMark, Cells | Filled | Open>;
    private cells: List<Cell>;
    // For each list where the cells of its elements are.
    private lists: List<Uint32Vector>;
    // The written elements of filled arrays, and where each is, by object and position.
    private elements: List<Element>;
    private written: PairIndex;
    // For each filled array one more than the element that was written last, or zero.
    private last: Uint32Vector;
    // The keys of maps and sets.
    entries: Entries;

    constructor() {
        this.entries = new Entries();
        this.objects = new Table<ObjectMark, Cells | Filled | Open>();
        this.cells = createList<Cell>();
        this.lists = createList<Uint32Vector>();
        this.elements = createList<Element>();
        this.written = new PairIndex();
        this.last = new Uint32Vector(0xffff_ffff);
    }

    // An object with empty cells.
    make(this: mut<Memory>, count: uint32): ObjectId {
        return this.allocate(count, null);
    }

    allocate(this: mut<Memory>, count: uint32, allocation: Allocation | null): ObjectId {
        const id = new Id<ObjectMark>(this.objects.count());
        const first = rowCount(this.cells);
        for (let position: uint32 = 0; position < count; position += 1) appendRow(this.cells, emptyCell);
        this.objects.append(new Cells(first, count, allocation));
        return id;
    }

    allocation(object: ObjectId): Allocation | null {
        const row = this.objects.at(object);
        return is<Cells>(row) ? row.allocation : null;
    }

    retire(this: mut<Memory>, object: ObjectId): void {
        const row = this.objects.at(object);
        if (!is<Cells>(row) || row.allocation === null) throw new Error("Expected a machine allocation");
        const ended = new Allocation(row.allocation.type, row.allocation.kind, true);
        const cells = new Cells(row.first, row.count, ended);
        this.objects.exchange(object, cells);
    }

    // The same for a list.
    open(this: mut<Memory>, count: uint32): ObjectId {
        const id = new Id<ObjectMark>(this.objects.count());
        this.objects.append(new Open(rowCount(this.lists)));
        appendRow(this.lists, new Uint32Vector(0xffff_ffff));
        for (let position: uint32 = 0; position < count; position += 1) this.push(id, emptyCell);
        return id;
    }

    // Move indices only. An end can observe the new length from its first instruction.
    detach(this: mut<Memory>, object: ObjectId, left: uint32): ObjectId {
        const list = this.listOf(object);
        const id = new Id<ObjectMark>(this.objects.count());
        let suffix = new Uint32Vector(0xffff_ffff);
        const count = rowAt(this.lists, list).count();
        for (let i = left; i < count; i += 1) suffix.append(rowAt(this.lists, list).at(i));
        editRow(this.lists, list).truncate(left);
        this.objects.append(new Open(rowCount(this.lists)));
        appendRow(this.lists, move(suffix));
        return id;
    }

    // A map or a set. Its values are the elements of the list, and its keys those of the next one. The place of an entry
    // that was removed stays empty.
    book(this: mut<Memory>): ObjectId {
        const id = this.open(0);
        this.open(0);
        return id;
    }

    keysOf(map: ObjectId): ObjectId { return new Id<ObjectMark>(map.position + 1); }

    // Whether an entry was removed here.
    gap(object: ObjectId, position: uint32): boolean {
        return is<Open>(this.objects.at(object)) && this.read(object, position).value === null;
    }

    private listOf(object: ObjectId): uint32 {
        const row = this.objects.at(object);
        if (!is<Open>(row)) throw new Error("Expected a list");
        return row.list;
    }

    push(this: mut<Memory>, object: ObjectId, value: Cell): void {
        const list = this.listOf(object);
        const place = rowCount(this.cells);
        let places: mut<Uint32Vector> = editRow(this.lists, list);
        places.append(place);
        appendRow(this.cells, value);
    }

    // The element gets the position, and those from there on move up.
    insert(this: mut<Memory>, object: ObjectId, position: uint32, value: Cell): void {
        this.push(object, value);
        const list = this.listOf(object);
        let places: mut<Uint32Vector> = editRow(this.lists, list);
        const last = places.count() - 1;
        const place = places.at(last);
        for (let next = last; next > position; next -= 1) {
            const moved = places.at(next - 1);
            places.replace(next, moved);
        }
        places.replace(position, place);
    }

    // Takes an element out. Those after it move down.
    remove(this: mut<Memory>, object: ObjectId, position: uint32): Cell {
        const list = this.listOf(object);
        let places: mut<Uint32Vector> = editRow(this.lists, list);
        const place = places.at(position);
        for (let next = position + 1; next < places.count(); next += 1) {
            const moved = places.at(next);
            places.replace(next - 1, moved);
        }
        places.pop();
        return rowAt(this.cells, place);
    }

    fill(this: mut<Memory>, length: uint32, zero: Cell): ObjectId {
        const id = new Id<ObjectMark>(this.objects.count());
        this.objects.append(new Filled(length, zero, this.last.count()));
        this.last.append(0);
        return id;
    }

    count(object: ObjectId): uint32 {
        const row = this.objects.at(object);
        if (is<Open>(row)) return rowAt(this.lists, row.list).count();
        return is<Cells>(row) ? row.count : row.length;
    }

    // The zero value of a filled array, or null for an object with a cell for each position.
    zero(object: ObjectId): Cell | null {
        const row = this.objects.at(object);
        return is<Filled>(row) ? row.zero : null;
    }

    private find(object: ObjectId, position: uint32): uint32 | null {
        const row = this.objects.at(object);
        if (is<Filled>(row)) {
            if (position >= row.length) throw new Error("No such element");
            return this.written.lookup(object.position, position);
        }
        if (is<Open>(row)) return rowAt(this.lists, row.list).at(position);
        if (position >= row.count) throw new Error("No such cell");
        return row.first + position;
    }

    has(object: ObjectId, position: uint32): boolean { return this.find(object, position) !== null; }

    read(object: ObjectId, position: uint32): Cell {
        const cell = this.find(object, position);
        if (cell !== null) return rowAt(this.cells, cell);
        const zero = this.zero(object);
        if (zero === null) throw new Error("A cell without a value");
        return zero;
    }

    write(this: mut<Memory>, object: ObjectId, position: uint32, value: Cell): void {
        const cell = this.find(object, position);
        if (cell !== null) {
            replaceRow(this.cells, cell, value);
            return;
        }
        const row = this.objects.at(object);
        if (!is<Filled>(row)) throw new Error("A cell without a place");
        const place = rowCount(this.cells);
        const list = row.elements;
        this.written.insert(object.position, position, place);
        appendRow(this.elements, new Element(position, this.last.at(list)));
        this.last.replace(list, rowCount(this.elements));
        appendRow(this.cells, value);
    }

    // The positions that have a cell, from the first to the last. For a filled array these are the written ones.
    positions(object: ObjectId): Uint32Vector {
        let result = new Uint32Vector(0xffff_ffff);
        const row = this.objects.at(object);
        if (!is<Filled>(row)) {
            const count = this.count(object);
            for (let position: uint32 = 0; position < count; position += 1) result.append(position);
            return move(result);
        }
        let next = this.last.at(row.elements);
        while (next !== 0) {
            const element = rowAt(this.elements, next - 1);
            result.append(element.position);
            next = element.before;
        }
        return ascending(result);
    }
}

function ascending(positions: Uint32Vector): Uint32Vector {
    const order = new OrderedPositions(positions.count(), (left, right) => {
        const first = positions.at(left);
        const second = positions.at(right);
        // Each written position occurs once and the two runs of the merge are disjoint.
        return first < second ? -1 : 1;
    });
    let result = new Uint32Vector(0xffff_ffff);
    for (let index: uint32 = 0; index < order.count(); index += 1) result.append(positions.at(order.at(index)));
    return move(result);
}
