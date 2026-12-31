import type { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { borrow, mut, uint32 } from "@platform/core";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "@platform/list";

// Comment lines are kept apart from executable statements. Only rows with comments need storage.
export class Comments<Row> {
    private positions: PairIndex;
    private groups: List<List<string>>;
    private readonly empty: List<string>;

    constructor() {
        this.positions = new PairIndex();
        this.groups = createList<List<string>>();
        this.empty = createList<string>();
    }

    add(this: mut<Comments<Row>>, owner: Id<Row>, trailing: boolean, line: string): void {
        const side: uint32 = trailing ? 1 : 0;
        let position = this.positions.lookup(owner.position, side);
        if (position === null) {
            position = rowCount(this.groups);
            this.positions.insert(owner.position, side, position);
            appendRow(this.groups, createList<string>());
        }
        appendRow(editRow(this.groups, position), line);
    }

    at(owner: Id<Row>, trailing: boolean): borrow<List<string>, this> {
        const position = this.positions.lookup(owner.position, trailing ? 1 : 0);
        if (position === null) {
            return this.empty;
        }
        return rowAt(this.groups, position);
    }

    separate(this: mut<Comments<Row>>, owner: Id<Row>): void {
        this.positions.insert(owner.position, 2, 1);
    }
    blank(owner: Id<Row>): boolean {
        return this.positions.lookup(owner.position, 2) !== null;
    }
    has(owner: Id<Row>): boolean {
        return this.positions.lookup(owner.position, 0) !== null || this.positions.lookup(owner.position, 1) !== null;
    }
}
