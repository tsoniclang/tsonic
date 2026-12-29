import { IdList } from "../base/identity/list.js";
import { Id } from "../base/identity/id.js";
import type { Ways } from "../core/bodies/ways.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import type { Block } from "../core/storage/block.js";
import type { Body } from "../core/bodies/body.js";
import type { OperationId, OperationRow } from "../core/operations/operation.js";
import { blocksOf } from "../core/bodies/walk.js";
import { Error, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";

// The operations of a body that are left, and what each block then contains.
export class Kept {
    // A retained transfer can need a second operation after substitution.
    private choices: Uint32Vector;
    private omitted: List<IdList<OperationRow>>;
    private marks: Uint32Vector;
    expanded: boolean;
    // One more than the first list of an operation with blocks. The root block has the list 0.
    private firsts: Uint32Vector;
    // One for each protected region whose handler no error reaches.
    private quiet: Uint32Vector;
    lists: List<IdList<OperationRow>>;
    count: uint32;

    constructor(operations: uint32) {
        this.choices = zeros(operations);
        this.omitted = createList<IdList<OperationRow>>();
        appendRow(this.omitted, new IdList<OperationRow>());
        this.marks = zeros(operations);
        this.firsts = zeros(operations);
        this.quiet = zeros(operations);
        this.lists = createList<IdList<OperationRow>>();
        this.count = 0;
        this.expanded = false;
        appendRow(this.lists, new IdList<OperationRow>());
    }

    choose(this: mut<Kept>, id: OperationId, list: uint32, yes: boolean): void {
        this.choices.replace(id.position, yes ? 2 : 1);
        editRow(this.omitted, list).append(id);
    }

    chosen(id: OperationId): boolean | null {
        const answer = this.choices.at(id.position);
        return answer === 1 ? false : answer === 2 ? true : null;
    }

    visited(id: OperationId): boolean {
        return this.has(id) || this.choices.at(id.position) !== 0;
    }

    has(id: OperationId): boolean {
        return this.marks.at(id.position) !== 0;
    }

    convert(this: mut<Kept>, id: OperationId): void {
        this.marks.replace(id.position, 2);
        this.expanded = true;
    }

    width(id: OperationId): uint32 {
        return this.marks.at(id.position);
    }

    keep(this: mut<Kept>, id: OperationId, list: uint32): void {
        this.choices.replace(id.position, 0);
        this.quiet.replace(id.position, 0);
        this.marks.replace(id.position, 1);
        this.count += 1;
        editRow(this.lists, list).append(id);
    }

    // The lists still name it. Whoever reads them asks `has`.
    drop(this: mut<Kept>, id: OperationId): void {
        this.marks.replace(id.position, 0);
        this.choices.replace(id.position, 3);
        this.count -= 1;
    }

    // Returns the list of the first block.
    open(this: mut<Kept>, id: OperationId, blocks: uint32): uint32 {
        const first = rowCount(this.lists);
        this.firsts.replace(id.position, first + 1);
        for (let part: uint32 = 0; part < blocks; part += 1) {
            appendRow(this.lists, new IdList<OperationRow>());
            appendRow(this.omitted, new IdList<OperationRow>());
        }
        return first;
    }

    private clear(this: mut<Kept>, list: IdList<OperationRow>): void {
        for (let i: uint32 = 0; i < list.count(); i += 1) {
            this.marks.replace(list.at(i).position, 0);
            this.quiet.replace(list.at(i).position, 0);
        }
        this.count -= list.count();
    }

    // The two blocks of a loop start again.
    rewind(this: mut<Kept>, first: uint32): void {
        while (rowCount(this.lists) > first) {
            const list = popRow(this.lists);
            this.clear(list);
            const omitted = popRow(this.omitted);
            for (let i: uint32 = 0; i < omitted.count(); i += 1) {
                const id = omitted.at(i);
                this.choices.replace(id.position, 0);
                this.quiet.replace(id.position, 0);
            }
        }
        for (let i: uint32 = 0; i < 2; i += 1) {
            appendRow(this.lists, new IdList<OperationRow>());
            appendRow(this.omitted, new IdList<OperationRow>());
        }
    }

    // No error reaches the handler of this protected region, so it has none.
    silence(this: mut<Kept>, id: OperationId): void {
        this.quiet.replace(id.position, 1);
    }
    handles(id: OperationId): boolean {
        return this.quiet.at(id.position) === 0;
    }

    // The operation was the last one of the list. Its first block takes its place.
    unwrap(this: mut<Kept>, id: OperationId, list: uint32): void {
        const first = this.list(id, 0);
        const inside = exchangeRow(this.lists, first, new IdList<OperationRow>());
        this.drop(id);
        const transferred = exchangeRow(this.omitted, first, new IdList<OperationRow>());
        editRow(this.omitted, list).append(id);
        for (let i: uint32 = 0; i < transferred.count(); i += 1) {
            editRow(this.omitted, list).append(transferred.at(i));
        }
        editRow(this.lists, list).pop();
        for (let i: uint32 = 0; i < inside.count(); i += 1) {
            editRow(this.lists, list).append(inside.at(i));
        }
    }

    // Both branch selection and substitution can discard operations. Use the same mask for the body and its proof.
    project(ways: Ways, into: mut<Ways>): void {
        if (ways.count() !== this.marks.count() || into.count() !== 0) {
            throw new Error("Wrong operation domain for template ways");
        }
        let numbers = new Uint32Vector(ways.count());
        for (let i: uint32 = 0; i < ways.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            // Removing a scope's last operation moves normal departure back to its predecessor.
            const kept = this.has(id);
            const before = into.count();
            numbers.append(kept || before === 0 ? before + 1 : before);
            if (!kept) {
                continue;
            }
            if (!ways.reached(id)) {
                if (this.width(id) === 2) {
                    into.skip();
                }
                into.skip();
                continue;
            }
            // The transfer retains its origin and effects. Only its
            // normal successor can reach the infallible union conversion.
            const exit = ways.exit(id);
            into.add(ways.fails(id), ways.completes(id), exit === 0 ? 0 : numbers.at(exit - 1));
            if (this.width(id) === 2) {
                if (ways.completes(id)) {
                    into.add(false, true, 0);
                } else {
                    into.skip();
                }
            }
        }
    }

    list(id: OperationId, part: uint32): uint32 {
        return this.firsts.at(id.position) - 1 + part;
    }
}

// All operations, for a body whose source is still to be checked.
export function allOf(body: Body): Kept {
    let kept = new Kept(body.rows.operations.count());
    let blocks = createList<Block>();
    appendRow(blocks, body.root);
    for (let next: uint32 = 0; next < rowCount(blocks); next += 1) {
        const block: Block = rowAt(blocks, next);
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const id = body.rows.operation(block, position);
            kept.keep(id, next);
            const inside = blocksOf(body.rows.operations.at(id).operation);
            if (rowCount(inside) === 0) {
                continue;
            }
            kept.open(id, rowCount(inside));
            for (let part: uint32 = 0; part < rowCount(inside); part += 1) {
                appendRow(blocks, rowAt(inside, part));
            }
        }
    }
    return move(kept);
}
