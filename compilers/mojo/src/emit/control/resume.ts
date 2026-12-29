import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { Error, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorAnd, operatorEqual, operatorLess, operatorLessEqual } from "../../tree/operator.js";
import { Assign, If, type Statement, Variable } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { headPart } from "./suspend.js";
import type { PointRange } from "../slots/point.js";

// The way back to a point: the step begins at the top and skips what is before its point.
export class Resume {
    private readonly binding: Id<Binding>;
    // For each open block, the first statement of its group and the last entry before it.
    private starts: Uint32Vector;
    private entries: Uint32Vector;
    private last: uint32;

    // `used` says whether the body has points.
    constructor(frame: mut<Frame>, used: boolean) {
        this.binding = frame.link.tree.bindings.add(new Binding(used ? "resume" : null));
        this.starts = new Uint32Vector(0xffff_ffff);
        this.entries = new Uint32Vector(0xffff_ffff);
        this.last = 0;
    }

    // var resume = frame.base.head.state
    declare(frame: mut<Frame>, state: ExpressionId): void {
        const type = frame.link.plain(intrinsicUInt32);
        frame.statement(new Variable(this.binding, type, state));
    }

    enter(this: mut<Resume>, frame: Frame): void {
        this.starts.append(frame.written());
        this.entries.append(this.last);
    }

    leave(this: mut<Resume>): void {
        this.starts.pop();
        this.entries.pop();
    }

    // Only the entry itself consumes its number. The writer may omit unreachable operations.
    entry(this: mut<Resume>, frame: mut<Frame>, number: uint32): ExpressionId {
        if (number <= this.last) {
            throw new Error("Resume entries must be written once and in order");
        }
        this.last = number;
        return this.at(frame, number);
    }

    // The end of the statements before an operation with a point: they run only if the step does not go further. `declared` is a
    // variable that they fill.
    group(this: mut<Resume>, frame: mut<Frame>, declared: Statement | null): void {
        frame.flush();
        const start = this.starts.pop();
        if (this.entries.at(this.entries.count() - 1) !== this.last) {
            throw new Error("A fresh entry test would hide a resume point");
        }
        const inside = frame.cut(start);
        if (declared !== null) {
            frame.statement(declared);
        }
        if (inside.count() !== 0) {
            const test = this.at(frame, 0);
            const block = frame.link.tree.block(inside);
            frame.statement(new If(test, block, null));
        }
        this.starts.append(frame.written());
    }

    // The end of an operation with points. If others follow, it is skipped on the way to them.
    behind(this: mut<Resume>, frame: mut<Frame>, last: uint32 | null): void {
        frame.flush();
        const start = this.starts.pop();
        this.entries.pop();
        this.entries.append(this.last);
        if (last !== null) {
            if (last < this.last) {
                throw new Error("A resume point lies beyond its group");
            }
            const inside = frame.cut(start);
            const name = reference(frame.link.tree, this.binding);
            const end = integer(frame.link.tree, last);
            const test = binary(frame.link.tree, operatorLessEqual, name, end);
            const block = frame.link.tree.block(inside);
            frame.statement(new If(test, block, null));
        }
        this.starts.append(frame.written());
    }

    write(frame: mut<Frame>, number: uint32): void {
        const assignment = this.set(frame, number);
        frame.statement(assignment);
    }

    private set(frame: mut<Frame>, number: uint32): Assign {
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return new Assign(name, value);
    }

    // Only a jump to a loop surrounding the suspension ends the closing edge.
    arrive(frame: mut<Frame>, points: PointRange, reset: boolean): void {
        if (!points.any()) {
            return;
        }
        const closing = headPart(frame, "closing");
        const inside = this.among(frame, points);
        const current = binary(frame.link.tree, operatorAnd, closing, inside);
        const no = truth(frame.link.tree, false);
        let end = new IdList<Statement>();
        end.append(frame.link.tree.addStatement(new Assign(closing, no)));
        if (reset) {
            const zero = this.set(frame, 0);
            end.append(frame.link.tree.addStatement(zero));
        }
        const block = frame.link.tree.block(end);
        frame.statement(new If(current, block, null));
    }

    // resume == 2
    private at(frame: mut<Frame>, number: uint32): ExpressionId {
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return binary(frame.link.tree, operatorEqual, name, value);
    }

    // resume < 2
    before(frame: mut<Frame>, number: uint32): ExpressionId {
        if (number <= this.last) {
            throw new Error("A resume point lies in the following group");
        }
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return binary(frame.link.tree, operatorLess, name, value);
    }

    // 2 <= resume and resume <= 3
    among(frame: mut<Frame>, range: PointRange): ExpressionId {
        if (range.first === range.last) {
            return this.at(frame, range.first);
        }
        const first = integer(frame.link.tree, range.first);
        const name = reference(frame.link.tree, this.binding);
        const least = binary(frame.link.tree, operatorLessEqual, first, name);
        const again = reference(frame.link.tree, this.binding);
        const last = integer(frame.link.tree, range.last);
        const most = binary(frame.link.tree, operatorLessEqual, again, last);
        return binary(frame.link.tree, operatorAnd, least, most);
    }
}
