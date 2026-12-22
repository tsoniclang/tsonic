import { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import type { Taken } from "../core/place.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { kindNever, kindUnion, kindVoid } from "../types/domains.js";
import { ownedPassing, readPassing, type PassingMode } from "../types/type-rows.js";
import { Scalar, truth } from "../types/value.js";
import type { TypedRows } from "../typing/body.js";
import { ArrayValue, Building, Element, FinFrom, Present, Projection, Tested, View, Transfer, Calculation,
    Choice, Comparison, Conversion, DefaultObject, DirectCall, type ExpressionId, Negation, Read,
    ShortCircuit, type TypedExpression, UnaryCalculation } from "../typing/expressions.js";
import { buildArray, finite, Snapshot } from "./arrays.js";
import { presentArm, retained } from "./coalesce.js";
import { emptyObject } from "./construction.js";
import { indexed, named, projected, rootOf, Segment } from "./places.js";
import { deliver, read } from "./transfers.js";
import { invoke } from "./calls.js";
import { Fork, predicate } from "./conditions.js";
import type { Frame } from "./frame.js";
import { binary, unary } from "./operators.js";
import { test, tested, widen } from "./unions.js";
import { constant } from "./values.js";
import { Arm, Computed, ConvertInput, Finish, Project, Selection, type Task, Visit } from "./tasks.js";

// A completed expression leaves one value on the stack, including a null for void or no return.
class Expressions {
    private segments: Arena<Segment>;
    private pending: List<Task>;
    private values: List<Taken | null>;

    constructor() {
        this.segments = new Arena<Segment>();
        this.pending = createList<Task>();
        this.values = createList<Taken | null>();
    }

    private push(this: mut<Expressions>, task: Task): void { appendRow(this.pending, task); }
    private put(this: mut<Expressions>, value: Taken | null): void { appendRow(this.values, value); }

    private visit(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        if (!frame.admit(row.node)) return;
        const op = row.meaning;
        if (is<Scalar>(op) || is<string>(op)) {
            this.put(constant(frame, row.type, op));
            return;
        }
        if (is<DefaultObject>(op)) {
            const result = emptyObject(frame, row);
            this.put(deliver(frame, row.node, result, visit.mode));
            return;
        }
        if (is<Read | Building | Element | Projection | View | Present | Transfer>(op)) {
            const leaf = is<Transfer>(op) ? op.operand : visit.id;
            this.push(new Project(visit, new Segment(leaf, null), is<Transfer>(op) ? op : null));
            return;
        }
        if (is<Tested>(op)) {
            this.match(frame, rows, visit, op);
            return;
        }
        this.push(new Finish(visit));
        if (is<DirectCall>(op)) {
            for (let i: uint32 = op.count; i > 0; i -= 1) {
                const mode = frame.targets.access(op.target, i - 1);
                const id = rows.argument(op.first, i - 1);
                const to = frame.targets.parameter(op.target, i - 1);
                if (to !== null && frame.targets.kind(to).same(kindUnion)) this.push(new ConvertInput(id, to));
                this.push(new Visit(id, mode));
            }
        } else if (is<ArrayValue>(op)) {
            for (let i = op.count; i > 0; i -= 1) {
                const id = rows.argument(op.first, i - 1);
                this.push(new ConvertInput(id, op.element));
                this.push(new Visit(id, ownedPassing));
            }
        } else if (is<FinFrom>(op)) this.push(new Visit(op.conversion.operand, ownedPassing));
        else if (is<Choice>(op)) this.choose(rows, op, visit.mode ?? ownedPassing);
        else if (is<ShortCircuit>(op)) this.push(new Visit(op.left, ownedPassing));
        else if (is<Calculation>(op)) this.pair(op.left, op.right);
        else if (is<Comparison>(op)) this.pair(op.left, op.right);
        else if (is<Conversion>(op)) this.push(new Visit(op.operand, ownedPassing));
        else if (is<UnaryCalculation>(op)) this.push(new Visit(op.operand, ownedPassing));
        else if (is<Negation>(op)) this.push(new Visit(op.operand, ownedPassing));
        else throw new Error("Fault in a checked body");
    }

    private choose(this: mut<Expressions>, rows: TypedRows, choice: Choice, mode: PassingMode): void {
        const check = rows.expressions.at(choice.test).meaning;
        const test = new Visit(choice.test, ownedPassing);
        if (is<Tested>(check) && check.retain) {
            this.push(new Finish(test));
            const access = retained(rows.expressions.at(check.subject), mode);
            this.push(new Visit(check.subject, access));
        } else this.push(test);
    }

    private match(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit, check: Tested): void {
        const leaf = check.subject;
        const root = rootOf(rows, leaf);
        const slot = named(frame, rows, root);
        if (slot !== null && check.known === null && !indexed(rows, leaf)) {
            const place = projected(frame, rows, leaf, slot, false);
            const row = rows.expressions.at(visit.id);
            const value = test(frame, rows.expressions.at(leaf).node, check, place);
            this.put(deliver(frame, row.node, value, visit.mode));
            return;
        }
        this.push(new Finish(visit));
        this.push(new Visit(leaf, readPassing));
    }

    // A segment follows the selected branch of a choice. Schedule outer indices last.
    private prepare(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, path: Segment): void {
        let leaves = new IdList<TypedExpression>();
        leaves.append(path.leaf);
        let next = path.next;
        while (next !== null) {
            const part = this.segments.at(next);
            leaves.append(part.leaf);
            next = part.next;
        }
        while (leaves.count() !== 0) {
            let current = leaves.pop();
            while (true) {
                const op = rows.expressions.at(current).meaning;
                if (is<Projection>(op)) current = op.base;
                else if (is<View>(op)) current = op.base;
                else if (is<Element>(op)) {
                    this.push(new Snapshot(current, op));
                    this.push(new Visit(op.index, ownedPassing));
                    current = op.base;
                } else break;
            }
        }
        const root = rootOf(rows, path.leaf);
        const slot = named(frame, rows, root);
        if (slot !== null) this.put(slot);
        else if (is<Present>(rows.expressions.at(root).meaning)) {
            if (frame.targets.kind(rows.expressions.at(root).type).same(kindNever)) {
                popRow(this.values);
                this.put(null);
            }
        } else this.push(new Visit(root, null));
    }

    private project(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Project): void {
        const root = rootOf(rows, task.path.leaf);
        const base = rows.expressions.at(root).meaning;
        if (is<Choice>(base)) {
            const suffix = this.segments.add(task.path);
            this.push(new Selection(task, suffix, base));
            this.choose(rows, base, readPassing);
        } else {
            this.push(new Computed(task));
            this.prepare(frame, rows, task.path);
        }
    }

    private select(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Selection): void {
        const visit = task.project.visit;
        const row = rows.expressions.at(visit.id);
        const computed = popRow(this.values);
        const test = predicate(frame, rows, task.choice.test, computed);
        const mode = visit.mode ?? ownedPassing;
        const scope = frame.scope();
        const result = mode.owned() ? frame.temporary(row.type) : frame.builder.loan(row.type, mode, scope);
        const fork = new Fork(test, result, task.choice.yes, task.choice.no, mode);
        this.arm(frame, row, new Arm(visit, fork, null, task));
    }

    private pair(this: mut<Expressions>, left: ExpressionId, right: ExpressionId): void {
        this.push(new Visit(right, ownedPassing));
        this.push(new Visit(left, ownedPassing));
    }

    private arm(this: mut<Expressions>, frame: mut<Frame>, row: TypedExpression, task: Arm): void {
        frame.arm();
        this.push(task);
        const first = task.yes === null;
        const child = first ? task.fork.yes : task.fork.no;
        if (child === null) this.put(constant(frame, row.type, truth(first)));
        else if (task.selection !== null) {
            const path = new Segment(child, task.selection.suffix);
            this.push(new Project(task.visit, path, task.selection.project.transfer));
        } else this.push(new Visit(child, task.fork.mode));
    }

    private finish(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        if (is<DirectCall>(op)) {
            value = invoke(frame, row, op, this.values);
        } else if (is<ArrayValue>(op)) {
            value = buildArray(frame, row, op, this.values);
        } else if (is<FinFrom>(op)) {
            value = finite(frame, row, op, popRow(this.values));
        } else if (is<Tested>(op)) {
            const source = popRow(this.values);
            // The first arm of a coalescing choice takes this value immediately after the predicate.
            if (op.retain) this.put(source);
            value = tested(frame, rows.expressions.at(op.subject).node, op, source);
        } else if (is<Choice | ShortCircuit>(op)) {
            const fork = Fork.begin(frame, rows, row, popRow(this.values), visit.mode);
            const yes = presentArm(frame, rows, row, fork, this.values);
            this.arm(frame, row, new Arm(visit, fork, yes, null));
            return;
        } else if (is<Comparison | Calculation>(op)) {
            const right = popRow(this.values);
            value = binary(frame, row, popRow(this.values), right);
        } else {
            value = unary(frame, row, popRow(this.values));
        }
        this.put(deliver(frame, row.node, value, visit.mode));
    }

    private joined(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Arm): void {
        const row = rows.expressions.at(task.visit.id);
        const yes = task.yes;
        const child = yes === null ? task.fork.yes : task.fork.no;
        let value = popRow(this.values);
        if (child !== null && task.selection === null) {
            const source = rows.expressions.at(child);
            value = widen(frame, source, source.type, row.type, value);
        }
        const block = task.fork.arm(frame, row, value);
        if (yes === null) {
            this.arm(frame, row, new Arm(task.visit, task.fork, block, task.selection));
            return;
        }
        const result = task.fork.finish(frame, row, yes, block);
        this.put(deliver(frame, row.node, result, task.visit.mode));
    }

    run(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
        this.push(new Visit(id, mode));
        return this.drain(frame, rows);
    }

    destination(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
        this.prepare(frame, rows, new Segment(id, null));
        return this.drain(frame, rows);
    }

    private drain(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): Taken | null {
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) this.visit(frame, rows, task);
            else if (is<Snapshot>(task)) {
                const index = popRow(this.values);
                if (index === null) {
                    popRow(this.values);
                    this.put(null);
                } else task.save(frame, rows, index);
            } else if (is<ConvertInput>(task)) {
                const source = rows.expressions.at(task.input);
                const input = popRow(this.values);
                this.put(widen(frame, source, source.type, task.to, input));
            } else if (is<Finish>(task)) this.finish(frame, rows, task.visit);
            else if (is<Project>(task)) this.project(frame, rows, task);
            else if (is<Selection>(task)) this.select(frame, rows, task);
            else if (is<Computed>(task)) {
                const root = popRow(this.values);
                const value = task.project.finish(frame, rows, root, this.segments);
                this.put(value);
            } else this.joined(frame, rows, task);
            if (frame.stopped()) return null;
        }
        if (rowCount(this.values) !== 1) throw new Error("Unexpected number of expression results");
        return popRow(this.values);
    }
}

export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    let work = new Expressions();
    return work.destination(frame, rows, id);
}

// The read still observes initialization and loan conflicts. It creates no second owner.
export function discard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
    const row = rows.expressions.at(id);
    const kind = frame.targets.kind(row.type);
    const place = is<Read | Building | Element | Projection | View | Choice>(row.meaning);
    const read = place && !kind.same(kindVoid) && !kind.same(kindNever);
    granted(frame, rows, id, read ? readPassing : null);
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    return granted(frame, rows, id, ownedPassing);
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id, mode);
}
