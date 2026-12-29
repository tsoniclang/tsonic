import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { Block as CoreBlock } from "@core/storage/block";
import type { OperationId } from "@core/operations/operation";
import type { LoopId } from "@core/storage/marks";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { Assign, jumpBreak, type Statement, Variable } from "../../tree/statement.js";
import { reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

// A way out of an outer loop. Mojo has no labels: `leave = True`, then `break`, and behind each loop on the way `if leave: break`.
class Jump implements ImplicitlyCopyable {
    // The loop that is named.
    readonly loop: LoopId;
    // Whether the loop goes on with its next round.
    readonly again: boolean;
    readonly flag: Id<Binding>;

    constructor(loop: LoopId, again: boolean, flag: Id<Binding>) {
        this.loop = loop;
        this.again = again;
        this.flag = flag;
    }
}

export type { Jump };

// A loop of the output that is open: one of the program, or one with a single round.
export class OpenLoop implements ImplicitlyCopyable {
    readonly mark: LoopId;
    // What a `continue` runs first. Null for a single round.
    readonly step: CoreBlock | null;
    // The round around the body, which `continue` leaves. Null if the step stands behind the body as it is.
    readonly round: LoopId | null;

    // The loop in the source. A single round has no loop operation.
    readonly operation: OperationId | null;

    constructor(mark: LoopId, step: CoreBlock | null, round: LoopId | null, operation: OperationId | null) {
        this.operation = operation;
        this.mark = mark;
        this.step = step;
        this.round = round;
    }
}

export class Jumps {
    // The open loops, outermost first.
    private loops: List<OpenLoop>;
    private rows: List<Jump>;
    // By row: one while a loop between the jump and its loop is being written.
    private open: Uint32Vector;

    constructor() {
        this.loops = createList<OpenLoop>();
        this.rows = createList<Jump>();
        this.open = new Uint32Vector(0xffff_ffff);
    }

    enter(this: mut<Jumps>, loop: OpenLoop): void {
        appendRow(this.loops, loop);
    }
    leave(this: mut<Jumps>): void {
        popRow(this.loops);
    }

    private around(mark: LoopId): uint32 {
        let position: uint32 = 0;
        while (!rowAt(this.loops, position).mark.same(mark)) {
            position += 1;
        }
        return position;
    }

    loop(mark: LoopId): OpenLoop {
        return rowAt(this.loops, this.around(mark));
    }
    innermost(mark: LoopId): boolean {
        return rowAt(this.loops, rowCount(this.loops) - 1).mark.same(mark);
    }

    // `break`, also out of a loop further out.
    out(this: mut<Jumps>, frame: mut<Frame>, loop: LoopId): void {
        if (this.innermost(loop)) {
            return frame.statement(jumpBreak);
        }
        this.start(frame, loop, false);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    // leave = True; break
    start(this: mut<Jumps>, frame: mut<Frame>, loop: LoopId, again: boolean): void {
        let found: uint32 | null = null;
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (row.loop.same(loop) && row.again === again) {
                found = position;
            }
        }
        if (found === null) {
            found = rowCount(this.rows);
            const flag = frame.link.tree.bindings.add(new Binding(again ? "again" : "leave"));
            appendRow(this.rows, new Jump(loop, again, flag));
            this.open.append(1);
        } else {
            this.open.replace(found, 1);
        }
        const flag = reference(frame.link.tree, rowAt(this.rows, found).flag);
        const yes = truth(frame.link.tree, true);
        frame.statement(new Assign(flag, yes));
        frame.statement(jumpBreak);
    }

    // The jump at this position, if it goes through the end of the loop that was written last.
    passing(position: uint32): Jump | null {
        return this.open.at(position) === 0 ? null : rowAt(this.rows, position);
    }
    // The jump arrived in its loop.
    arrive(this: mut<Jumps>, position: uint32): void {
        this.open.replace(position, 0);
    }

    // The body of a loop with the variables of the jumps to it, which are new in each round.
    declared(frame: mut<Frame>, loop: LoopId, body: IdList<Statement>): IdList<Statement> {
        let result = new IdList<Statement>();
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (!row.loop.same(loop)) {
                continue;
            }
            const type = frame.link.plain(intrinsicBool);
            const no = truth(frame.link.tree, false);
            result.append(frame.link.tree.addStatement(new Variable(row.flag, type, no)));
        }
        for (let position: uint32 = 0; position < body.count(); position += 1) {
            result.append(body.at(position));
        }
        return move(result);
    }
}
