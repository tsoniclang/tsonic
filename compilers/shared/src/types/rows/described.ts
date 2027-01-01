// What an evaluation can ask about a type. The kinds without a row here are shown by the table of the types alone.
import { PairIndex } from "../../base/identity/pair-index.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "./type-rows.js";

export class DescribedField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;

    constructor(name: owned<string>, type: TypeId) {
        this.name = name;
        this.type = type;
    }
}

export class DescribedInput implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;
    readonly owned: boolean;
    // Whether it takes the remaining arguments, as in `...items: Slice<T>`.
    readonly rest: boolean;

    constructor(name: owned<string>, type: TypeId, owned: boolean, rest: boolean) {
        this.rest = rest;
        this.name = name;
        this.type = type;
        this.owned = owned;
    }
}

// A constructor that takes public fields, and the public fields that it does not take.
export class Construction {
    readonly inputs: List<DescribedInput>;
    readonly missing: List<DescribedField>;

    constructor(inputs: owned<List<DescribedInput>>, missing: owned<List<DescribedField>>) {
        this.inputs = move(inputs);
        this.missing = move(missing);
    }
}

export class ClassFlags implements ImplicitlyCopyable {
    readonly hidden: boolean;
    readonly drop: boolean;
    readonly finish: boolean;

    constructor(hidden: boolean, drop: boolean, finish: boolean) {
        this.hidden = hidden;
        this.drop = drop;
        this.finish = finish;
    }
}

export class DescribedClass {
    readonly fields: List<DescribedField>;
    readonly construction: Construction | null;
    readonly flags: ClassFlags;

    constructor(fields: owned<List<DescribedField>>, construction: owned<Construction | null>, flags: ClassFlags) {
        this.fields = move(fields);
        this.construction = move(construction);
        this.flags = flags;
    }
}

// The members in the order that a library sees, without `null`.
export class DescribedUnion {
    readonly members: List<TypeId>;
    readonly absent: boolean;

    constructor(members: owned<List<TypeId>>, absent: boolean) {
        this.members = move(members);
        this.absent = absent;
    }
}

// A call of `ast`: the type of its result, and whose AST it is. Null if the input of the call says that.
export class DescribedCall implements ImplicitlyCopyable {
    readonly result: TypeId;
    readonly subject: TypeId | null;

    constructor(result: TypeId, subject: TypeId | null) {
        this.result = result;
        this.subject = subject;
    }
}

export class Descriptions {
    private shown: PairIndex;
    private classes: PairIndex;
    private classRows: List<DescribedClass>;
    private unions: PairIndex;
    private unionRows: List<DescribedUnion>;
    // By the position of the external operation.
    private calls: PairIndex;
    private callRows: List<DescribedCall>;

    constructor() {
        this.shown = new PairIndex();
        this.classes = new PairIndex();
        this.classRows = createList<DescribedClass>();
        this.unions = new PairIndex();
        this.unionRows = createList<DescribedUnion>();
        this.calls = new PairIndex();
        this.callRows = createList<DescribedCall>();
    }

    show(this: mut<Descriptions>, type: TypeId): void {
        this.shown.insert(type.position, 0, 1);
    }
    shows(type: TypeId): boolean {
        return this.shown.lookup(type.position, 0) !== null;
    }

    hasClass(type: TypeId): boolean {
        return this.classes.lookup(type.position, 0) !== null;
    }

    addClass(this: mut<Descriptions>, type: TypeId, row: owned<DescribedClass>): void {
        this.classes.insert(type.position, 0, rowCount(this.classRows));
        appendRow(this.classRows, move(row));
    }

    classOf(type: TypeId): borrow<DescribedClass, this> {
        const position = this.classes.lookup(type.position, 0);
        if (position === null) {
            throw new Error("The class was not followed");
        }
        return rowAt(this.classRows, position);
    }

    hasUnion(type: TypeId): boolean {
        return this.unions.lookup(type.position, 0) !== null;
    }

    addUnion(this: mut<Descriptions>, type: TypeId, row: owned<DescribedUnion>): void {
        this.unions.insert(type.position, 0, rowCount(this.unionRows));
        appendRow(this.unionRows, move(row));
    }

    unionOf(type: TypeId): borrow<DescribedUnion, this> {
        const position = this.unions.lookup(type.position, 0);
        if (position === null) {
            throw new Error("The union was not followed");
        }
        return rowAt(this.unionRows, position);
    }

    addCall(this: mut<Descriptions>, operation: uint32, row: DescribedCall): void {
        this.calls.insert(operation, 0, rowCount(this.callRows));
        appendRow(this.callRows, row);
    }

    callOf(operation: uint32): DescribedCall | null {
        const position = this.calls.lookup(operation, 0);
        return position === null ? null : rowAt(this.callRows, position);
    }
}
