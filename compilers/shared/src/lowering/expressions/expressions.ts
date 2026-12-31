import { ProofOnly, Complete, Observe } from "../../core/bodies/structure.js";
import { Child } from "../../core/bodies/links.js";
import {
    ArmInstalls,
    Coalesce,
    Prefix,
    Conditional,
    Read as BindingRead,
    ShortCircuit as Logical,
} from "../../core/bodies/expressions.js";
import { Arena } from "../../base/identity/arena.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Id } from "../../base/identity/id.js";
import { type Taken } from "../../core/storage/place.js";
import { type owned, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { kindNever, kindVoid, kindSlice } from "../../types/domains/domains.js";
import {
    mutablePassing,
    ownedPassing,
    readPassing,
    type PassingMode,
    type TypeId,
} from "../../types/rows/type-rows.js";
import { compareIdentity, PlainSubject } from "../../types/domains/operators.js";
import { truth } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    ArrayValue,
    ListSource,
    ListValue,
    RecordSource,
    RecordValue,
    Awaiting,
    Building,
    Element,
    Joining,
    Present,
    Projection,
    ResourceCall,
    Tested,
    View,
    Transfer,
    Calculation,
    Choice,
    Comparison,
    Conversion,
    ScalarView,
    DirectCall,
    ErrorValue,
    type ExpressionId,
    Negation,
    OpenCalculation,
    Read,
    ShortCircuit,
    Shown,
    type TypedExpression,
    UnaryCalculation,
    ValueCall,
} from "../../typing/rows/expressions.js";
import { Fill, leading, Snapshot, spreadInput } from "./arrays.js";
import { retained } from "./coalesce.js";
import { indexed, named, pathKind, projected, rootOf, Segment } from "../places/places.js";
import { deliver } from "../places/transfers.js";
import { Tested as TestedOperand, Fork, predicate } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { partsOf } from "../calls/joining.js";
import { converts, test, widen, widenInput, widenArm } from "../places/unions.js";
import { constant, resultOfExpression } from "../values/values.js";
import {
    Arm,
    CloneInput,
    Computed,
    ConvertInput,
    CopiedInput,
    Fallback,
    Finish,
    IndexInput,
    JobInput,
    PathPart,
    Project,
    scheduleIndices,
    Selection,
    type Task,
    Visit,
} from "./tasks.js";
import { Results, finishKind, finishTest } from "./results.js";

// Each arm of a repeatable choice retains its own access to its captures.
function calleeArm(rows: TypedRows, id: ExpressionId): Visit {
    return Visit.callee(rows, id, rows.changes(id) ? mutablePassing : readPassing);
}

function open(frame: mut<Frame>, row: TypedExpression): void {
    frame.occurrences.expression(frame.builder, new Origin(row.node, roleWritten), row.type);
}

function directRead(frame: mut<Frame>, row: TypedExpression, slot: SlotId, mode: PassingMode): void {
    open(frame, row);
    const kind = new BindingRead(frame.builder.binding(slot), frame.builder.acquisition(null));
    frame.occurrences.endExpression(frame.builder, kind, mode, null);
}

function absent(frame: Frame, rows: TypedRows, choice: Choice): boolean {
    const yes = rows.expressions.at(choice.yes);
    return is<Present>(yes.meaning) && frame.targets.kind(yes.type).same(kindNever);
}

// A bare coalescence can return the payload or keep the original union.
// Every other conversion needs a child on the selected arm.
function implicit(rows: TypedRows, id: ExpressionId, result: TypeId): boolean {
    const row = rows.expressions.at(id);
    const present = row.meaning;
    return is<Present>(present) && (row.type.same(result) || rows.expressions.at(present.source).type.same(result));
}

// Objects are only looked at.
function compared(op: Comparison): PassingMode {
    const subject = op.subject;
    return is<PlainSubject>(subject) && subject.same(compareIdentity) ? readPassing : ownedPassing;
}

// Whether the operand of a request has the value of this local from its initializer.
function answered(frame: Frame, rows: TypedRows, id: ExpressionId): boolean {
    if (!frame.fragment || !is<Read>(rows.expressions.at(id).meaning)) {
        return false;
    }
    return rows.known.constant(rows.expressions, id) !== null || rows.known.deferred(rows.expressions, id) !== null;
}

class Expressions {
    private segments: Arena<Segment>;
    private pending: List<Task>;
    private results: Results;

    constructor() {
        this.segments = new Arena<Segment>();
        this.pending = createList<Task>();
        this.results = new Results();
    }

    private push(this: mut<Expressions>, task: owned<Task>): void {
        appendRow(this.pending, move(task));
    }

    private fields(this: mut<Expressions>, rows: TypedRows, literal: RecordValue): void {
        for (let i = literal.count; i > 0; i -= 1) {
            const part = rows.part(literal, i - 1);
            if (part.place !== null) {
                this.push(new ConvertInput(part.value, part.type, part.access));
            }
            this.push(Visit.value(part.value, part.access));
        }
    }

    private elements(this: mut<Expressions>, rows: TypedRows, array: ArrayValue): void {
        for (let i = array.count; i > 0; i -= 1) {
            const id = rows.argument(array.first, i - 1);
            this.push(new ConvertInput(id, array.element, ownedPassing));
            this.push(Visit.value(id, ownedPassing));
        }
    }

    // Each part after the first source goes into the list before the next one is evaluated.
    private list(this: mut<Expressions>, rows: TypedRows, id: ExpressionId, list: ListValue): void {
        this.results.beginList();
        const start = leading(rows, list);
        let following: uint32 = 0;
        for (let i = list.count; i > 0; i -= 1) {
            const part = rows.argument(list.first, i - 1);
            if (i > start) {
                this.push(new Fill(id, part, following));
            }
            if (i === start) {
                this.push(new Fill(id, null, start));
            }
            if (!is<ListSource>(rows.expressions.at(part).meaning)) {
                following += 1;
                this.push(new ConvertInput(part, list.element, ownedPassing));
            }
            this.push(Visit.value(part, ownedPassing));
        }
        if (start === 0) {
            this.push(new Fill(id, null, start));
        }
    }

    // The texts that are joined, the first one on top.
    private texts(this: mut<Expressions>, rows: TypedRows, id: ExpressionId): void {
        const parts = partsOf(rows, id);
        for (let i = parts.count(); i > 0; i -= 1) {
            this.push(Visit.value(parts.at(i - 1), ownedPassing));
        }
    }

    private visit(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        if (!frame.admit(row.node)) {
            return;
        }
        const op = row.meaning;
        if (is<ListSource>(op)) {
            const lent = frame.targets.kind(rows.expressions.at(op.list).type).same(kindSlice);
            const input = spreadInput(frame, rows, row, op);
            this.push(Visit.value(input, lent ? readPassing : ownedPassing));
            return;
        }
        if (is<RecordSource>(op)) {
            this.push(new Finish(visit));
            this.push(Visit.value(op.value, op.lent ? readPassing : ownedPassing));
            return;
        }
        const type = visit.statement && is<Choice | ShortCircuit>(op) ? frame.targets.primitive(kindVoid) : row.type;
        frame.occurrences.expression(frame.builder, new Origin(row.node, roleWritten), type);
        if (this.results.immediate(frame, rows, row, visit)) {
            return;
        }
        if (frame.fragment && is<Read>(op)) {
            const source = rows.known.deferred(rows.expressions, visit.id);
            if (source !== null) {
                this.push(new Finish(visit));
                const same = rows.expressions.at(source).type.same(row.type);
                const mode = same ? visit.mode : (visit.mode ?? readPassing);
                if (mode !== null && !same) {
                    this.push(new ConvertInput(source, row.type, mode));
                }
                this.push(Visit.value(source, mode));
                return;
            }
        }
        const copied = is<Transfer>(op) && !op.moving ? op.operand : null;
        const input = is<ScalarView>(op) && op.requiresCheck(frame.targets.kind(row.type)) ? op.operand : copied;
        if (input !== null) {
            const target = frame.targets.copy(row.type, is<ScalarView>(op));
            if (target !== null) {
                this.push(new CloneInput(visit, target));
                this.push(Visit.value(input, readPassing));
                return;
            }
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
        if (is<ValueCall>(op)) {
            this.schedule(frame, rows, op);
        } else if (is<DirectCall>(op)) {
            this.inputs(frame, rows, op, false);
        } else if (is<ArrayValue>(op)) {
            this.elements(rows, op);
        } else if (is<ListValue>(op)) {
            this.list(rows, visit.id, op);
        } else if (is<RecordValue>(op)) {
            this.fields(rows, op);
        } else if (is<Joining>(op)) {
            this.texts(rows, visit.id);
        } else if (is<Choice>(op)) {
            const access = visit.statement ? readPassing : (visit.mode ?? ownedPassing);
            this.choose(frame, rows, op, access, row.type);
        } else if (is<ShortCircuit>(op)) {
            this.push(Visit.test(op.left));
        } else if (is<Calculation>(op)) {
            this.pair(op.left, op.right, ownedPassing);
        } else if (is<OpenCalculation>(op)) {
            if (op.right === null) {
                this.push(Visit.value(op.left, ownedPassing));
            } else {
                this.pair(op.left, op.right, ownedPassing);
            }
        } else if (is<Comparison>(op)) {
            this.pair(op.left, op.right, compared(op));
        } else if (is<Conversion>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<ScalarView>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<UnaryCalculation>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<Negation>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<ErrorValue>(op)) {
            this.push(Visit.value(op.source, ownedPassing));
        } else if (is<Awaiting>(op)) {
            frame.beginExpression();
            this.push(Visit.value(op.task, ownedPassing));
        } else if (is<Shown>(op)) {
            this.push(Visit.value(op.source, visit.mode ?? ownedPassing));
        } else if (is<ResourceCall>(op)) {
            this.operands(frame, rows, op);
        } else {
            throw new Error("Fault in a checked body");
        }
    }

    // An input of a function. Its type can be a union that has the type of the argument as an arm.
    private input(this: mut<Expressions>, frame: Frame, rows: TypedRows, given: ConvertInput): void {
        const copied = rows.copies(given.input);
        if (copied) {
            this.push(new CopiedInput(given.input, given.to));
        } else if (converts(frame, rows.expressions.at(given.input).type, given.to)) {
            this.push(given);
        }
        this.push(Visit.value(given.input, copied ? ownedPassing : given.mode));
    }

    // `held` says that the first input is there already.
    private inputs(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: DirectCall, held: boolean): void {
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const mode = frame.targets.access(call.target, i - 1);
            const id = rows.argument(call.first, i - 1);
            const to = frame.targets.parameter(call.target, i - 1);
            const plain = frame.targets.job(call.target, i - 1);
            if (plain !== null && to !== null) {
                this.push(new JobInput(id, to, plain));
            }
            if (held && i === 1) {
                if (to !== null && converts(frame, rows.expressions.at(id).type, to)) {
                    this.push(new ConvertInput(id, to, mode));
                }
            } else if (to === null) {
                this.push(Visit.value(id, mode));
            } else {
                this.input(frame, rows, new ConvertInput(id, to, mode));
            }
        }
    }

    private operands(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: ResourceCall): void {
        const to = call.input === null ? null : call.input.type;
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const id = rows.argument(call.first, i - 1);
            const mode = call.operation.inputs.at(i - 1);
            if (to !== null && i === call.count && converts(frame, rows.expressions.at(id).type, to)) {
                this.push(new ConvertInput(id, to, mode));
            }
            this.push(Visit.value(id, mode));
        }
    }

    // The function comes first and is held until the call.
    private schedule(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: ValueCall): void {
        const type = rows.expressions.at(call.callee).type;
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const input = frame.targets.input(type, i - 1);
            const id = rows.argument(call.first, i - 1);
            this.input(frame, rows, new ConvertInput(id, input.type, input.access));
        }
        this.push(Visit.callee(rows, call.callee, call.mode));
    }

    private choose(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        choice: Choice,
        mode: PassingMode,
        result: TypeId | null,
    ): void {
        const check = rows.expressions.at(choice.test).meaning;
        const test = Visit.test(choice.test);
        if (is<Tested>(check) && check.question.retain) {
            const access = retained(rows, check.subject, choice.yes, mode);
            if (absent(frame, rows, choice)) {
                this.push(Visit.value(check.subject, access));
                return;
            }
            const explicit = result === null || !implicit(rows, choice.yes, result);
            if (explicit) {
                open(frame, rows.expressions.at(choice.test));
            }
            this.push(new Finish(explicit ? test : Visit.value(choice.test, ownedPassing)));
            this.push(new Visit(check.subject, access, false, false, !explicit));
        } else {
            this.push(test);
        }
    }

    private match(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit, check: Tested): void {
        const leaf = check.subject;
        const root = rootOf(frame, rows, leaf);
        const slot = answered(frame, rows, root) ? null : named(frame, rows, root);
        if (slot !== null && check.known === null && !indexed(frame, rows, leaf)) {
            // Evaluate the named path under the test without introducing a second loan.
            let parts = createList<ExpressionId>();
            let current = leaf;
            while (!current.same(root)) {
                const step = rows.expressions.at(current);
                const member = step.meaning;
                // The test observes the carrier. Only its proof uses the remaining alternatives.
                if (current.same(leaf) && is<View>(member) && !member.payload) {
                    current = member.base;
                    continue;
                }
                open(frame, step);
                appendRow(parts, current);
                if (is<Projection>(member)) {
                    current = member.base;
                } else if (is<View>(member)) {
                    current = member.base;
                } else {
                    throw new Error("Expected a named test path");
                }
            }
            directRead(frame, rows.expressions.at(root), slot, readPassing);
            while (rowCount(parts) !== 0) {
                const id = popRow(parts);
                const kind = pathKind(frame, rows, id);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            }
            const place = projected(frame, rows, leaf, slot, false);
            const row = rows.expressions.at(visit.id);
            const observation = frame.builder.point(new Observe());
            const value = test(frame, rows.expressions.at(leaf), check, place, observation);
            this.results.put(deliver(frame, row.node, value, visit.mode, new Observe()));
            finishTest(frame, visit, check, null);
            return;
        }
        this.push(new Finish(visit));
        this.push(Visit.value(leaf, readPassing));
    }

    // `itself` asks for the place and not only for what it holds.
    private prepare(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, path: Segment, itself: boolean): void {
        scheduleIndices(frame, rows, this.segments, path, this.pending);
        const root = rootOf(frame, rows, path.leaf);
        const slot = !itself && answered(frame, rows, root) ? null : named(frame, rows, root);
        if (slot !== null) {
            if (!root.same(path.leaf) || path.next !== null) {
                directRead(frame, rows.expressions.at(root), slot, readPassing);
            }
            this.results.put(slot);
            return;
        }
        const current = rows.expressions.at(root);
        const branch = current.meaning;
        if (!is<Present>(branch)) {
            this.push(Visit.value(root, null));
        } else {
            const held = this.results.peek();
            if (!is<Id<Slot>>(held)) {
                throw new Error("Missing saved projection base");
            }
            const nested = branch.payload && (path.next !== null || !path.leaf.same(root));
            if (nested) {
                open(frame, current);
            }
            directRead(frame, rows.expressions.at(branch.source), held, readPassing);
            if (nested) {
                const kind = pathKind(frame, rows, root);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            }
        }
    }

    private project(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Project): void {
        const root = rootOf(frame, rows, task.path.leaf);
        const base = rows.expressions.at(root).meaning;
        const transfer = task.transfer;
        if (is<Choice>(base) && transfer !== null && !transfer.moving && root.same(transfer.operand)) {
            // Clone the loan of the joined type. Its arms may have different representations.
            this.push(new Computed(task));
            this.push(Visit.value(root, readPassing));
        } else if (is<Choice>(base)) {
            // The choice itself adds no step to the place of either arm.
            const suffix = root.same(task.path.leaf) ? task.path.next : this.segments.add(task.path);
            this.push(new Selection(task, suffix, base));
            this.choose(frame, rows, base, readPassing, suffix === null ? rows.expressions.at(root).type : null);
        } else {
            this.push(new Computed(task));
            this.prepare(frame, rows, task.path, transfer !== null && transfer.moving);
        }
    }

    private select(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        visit: Visit,
        choice: Choice | ShortCircuit,
        selection: Selection | null,
    ): void {
        const row = rows.expressions.at(
            selection !== null && selection.suffix === null ? selection.project.path.leaf : visit.id,
        );
        const mode = is<Choice>(choice) && visit.mode !== null ? visit.mode : ownedPassing;
        const left = this.results.take();
        if (left !== null && is<Choice>(choice) && absent(frame, rows, choice)) {
            const widenTo = visit.statement || (selection !== null && selection.suffix !== null) ? null : row.type;
            this.push(new Fallback(visit, choice.no, widenTo));
            if (visit.statement) {
                this.push(statement(frame, rows, choice.no));
            } else if (visit.invoked) {
                this.push(calleeArm(rows, choice.no));
            } else {
                this.child(frame, rows, selection, choice.no, mode);
            }
            return;
        }
        const id = is<Choice>(choice) ? choice.test : choice.left;
        const test = predicate(frame, rows, id, left);
        if (test === null) {
            frame.occurrences.stopExpression(frame.builder, visit.mode ?? ownedPassing);
            this.results.put(null);
            return;
        }
        const decision = frame.occurrences.decision();
        const slot = visit.statement ? null : resultOfExpression(frame, row.type, mode);
        const fork = Fork.begin(slot, choice, new TestedOperand(test, decision), mode);
        const yes = selection === null && !visit.statement ? this.results.present(frame, rows, row, fork) : null;
        this.arm(frame, rows, row, new Arm(visit, fork, yes, selection, null));
    }

    private pair(this: mut<Expressions>, left: ExpressionId, right: ExpressionId, mode: PassingMode): void {
        this.push(Visit.value(right, mode));
        this.push(Visit.value(left, mode));
    }

    private arm(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, row: TypedExpression, task: Arm): void {
        frame.arm();
        this.push(task);
        const first = task.yes === null;
        const child = first ? task.fork.yes : task.fork.no;
        const selection = task.selection;
        const mode = task.fork.mode;
        if (child === null) {
            this.results.put(task.visit.statement ? null : constant(frame, row.type, truth(first)));
        } else if (implicit(rows, child, row.type) && (selection === null || selection.suffix === null)) {
            // Coalesce already owns this child. Deliver the payload to the
            // fork without evaluating the left expression or opening a node.
            if (selection === null && !frame.admit(rows.expressions.at(child).node)) {
                return;
            }
            if (task.visit.statement) {
                // The left operand was observed once. Its payload is unused.
                this.results.take();
                this.results.put(null);
                return;
            }
            const visit = task.visit.invoked ? calleeArm(rows, child) : Visit.value(child, mode);
            const transfer = selection === null ? null : selection.project.transfer;
            const project = new Project(visit, new Segment(child, null), transfer);
            const held = this.results.take();
            const value = project.finish(frame, rows, held, this.segments);
            this.results.put(value);
        } else if (task.visit.statement) {
            this.push(statement(frame, rows, child));
        } else if (task.visit.invoked) {
            this.push(calleeArm(rows, child));
        } else {
            this.child(frame, rows, selection, child, mode);
        }
    }

    private child(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        selection: Selection | null,
        child: ExpressionId,
        mode: PassingMode,
    ): void {
        if (selection === null) {
            this.push(Visit.value(child, mode));
        } else {
            const project = selection.project;
            const transfer = project.transfer;
            const result = selection.suffix === null ? child : transfer === null ? project.visit.id : transfer.operand;
            open(frame, rows.expressions.at(result));
            this.push(new Project(Visit.value(result, mode), new Segment(child, selection.suffix), transfer));
        }
    }

    private fallback(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Fallback): void {
        let value = this.results.take();
        const target = task.widenTo;
        if (target !== null) {
            const source = rows.expressions.at(task.child);
            const wide = widenArm(frame, source, target, value);
            value = deliver(frame, source.node, wide, task.visit.mode, new ProofOnly());
        }
        this.results.put(task.visit.statement ? null : value);
        const take = frame.builder.point(new Complete());
        const effects = frame.occurrences.children(1, take);
        const result = frame.occurrences.child(take);
        finishKind(frame, task.visit, new Prefix<Child>(move(effects), result), value !== null);
    }

    private joined(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Arm): void {
        const selection = task.selection;
        const row = rows.expressions.at(
            selection !== null && selection.suffix === null ? selection.project.path.leaf : task.visit.id,
        );
        const yes = task.yes;
        const child = yes === null ? task.fork.yes : task.fork.no;
        let value = this.results.take();
        if (child !== null && task.fork.slot !== null && (selection === null || selection.suffix === null)) {
            const source = rows.expressions.at(child);
            // The union of an absence is a value of its own, also if the choice gives loans.
            const wide = implicit(rows, child, row.type)
                ? widen(frame, source, source.type, row.type, value)
                : widenArm(frame, source, row.type, value);
            value = deliver(frame, source.node, wide, task.fork.mode, new ProofOnly());
        }
        const arm = task.fork.arm(frame, row, value);
        if (yes === null) {
            const acquire = child !== null && implicit(rows, child, row.type) ? frame.builder.acquisition(null) : null;
            this.arm(frame, rows, row, new Arm(task.visit, task.fork, arm, task.selection, acquire));
            return;
        }
        const result = task.fork.finish(frame, row, yes.block, arm.block);
        const installs = new ArmInstalls(yes.install, arm.install);
        this.results.put(deliver(frame, row.node, result, task.visit.mode, new Observe()));
        const choice = task.selection === null ? row.meaning : task.selection.choice;
        const tested = frame.occurrences.child(task.fork.decision);
        const take = frame.builder.point(new Complete());
        const first = frame.occurrences.child(take);
        if (is<ShortCircuit>(choice)) {
            finishKind(
                frame,
                task.visit,
                new Logical<Child>(tested, choice.decisive, first, installs),
                result !== null,
            );
        } else if (
            is<Choice>(choice) &&
            implicit(rows, choice.yes, row.type) &&
            (selection === null || selection.suffix === null)
        ) {
            finishKind(frame, task.visit, new Coalesce<Child>(tested, first, task.acquire, installs), result !== null);
        } else {
            const second = frame.occurrences.child(take);
            finishKind(frame, task.visit, new Conditional<Child>(tested, first, second, installs), result !== null);
        }
    }

    run(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        id: ExpressionId,
        mode: PassingMode | null,
    ): Taken | null {
        this.push(Visit.value(id, mode));
        return this.drain(frame, rows);
    }

    condition(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
        this.push(Visit.test(id));
        return this.drain(frame, rows);
    }

    discard(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
        this.push(statement(frame, rows, id));
        this.drain(frame, rows);
    }

    destination(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        id: ExpressionId,
        mode: PassingMode,
    ): Taken | null {
        open(frame, rows.expressions.at(id));
        this.prepare(frame, rows, new Segment(id, null), true);
        const result = this.drain(frame, rows);
        if (!frame.stopped()) {
            if (result === null) {
                frame.occurrences.stopExpression(frame.builder, mode);
            } else {
                const kind = pathKind(frame, rows, id);
                frame.occurrences.endExpression(frame.builder, move(kind), mode, null);
            }
        }
        return result;
    }

    supplied(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
        const call = rows.expressions.at(id).meaning;
        if (!is<DirectCall>(call)) {
            throw new Error("Expected a call with its first input");
        }
        open(frame, rows.expressions.at(id));
        if (is<Id<Slot>>(first)) {
            const slot = frame.builder.rows.slots.at(first);
            const mode = slot.content;
            const operand = rows.argument(call.first, 0);
            directRead(frame, rows.expressions.at(operand), first, mode);
        }
        this.results.put(first);
        this.push(new Finish(Visit.value(id, ownedPassing)));
        this.inputs(frame, rows, call, true);
        return this.drain(frame, rows);
    }

    // Unvisited arguments and input conversions precede the one enclosing
    // finish on the stack. Never discard a branch join or an outer task.
    private interrupt(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): void {
        if (!this.results.stopped()) {
            return;
        }
        let initial = false;
        for (let i = rowCount(this.pending); i > 0; i -= 1) {
            const next = rowAt(this.pending, i - 1);
            if (is<Fill>(next)) {
                initial = initial || next.initial();
                continue;
            }
            if (is<Visit | ConvertInput | CopiedInput | JobInput>(next)) {
                continue;
            }
            if (!is<Finish>(next)) {
                return;
            }
            const mode = next.visit.mode;
            const row = rows.expressions.at(next.visit.id);
            const op = row.meaning;
            if (
                !is<
                    | DirectCall
                    | ValueCall
                    | ResourceCall
                    | ErrorValue
                    | Calculation
                    | Comparison
                    | OpenCalculation
                    | UnaryCalculation
                    | Negation
                    | Conversion
                    | ScalarView
                    | Shown
                    | Joining
                    | ArrayValue
                    | ListValue
                    | Awaiting
                >(op)
            ) {
                return;
            }
            while (rowCount(this.pending) >= i) {
                popRow(this.pending);
            }
            this.results.stop(frame, row, mode, initial);
            if (is<ListValue>(op)) {
                initial = false;
            }
        }
    }

    private drain(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): Taken | null {
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) {
                this.visit(frame, rows, task);
            } else if (is<Fill>(task)) {
                this.results.fill(frame, rows, task);
            } else if (is<PathPart>(task)) {
                const kind = pathKind(frame, rows, task.id);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            } else if (is<IndexInput>(task)) {
                if (this.results.peek() !== null) {
                    const snapshot = this.results.snapshot(frame, rows, this.segments, task);
                    this.push(move(snapshot));
                    this.push(Visit.value(task.element.index, ownedPassing));
                }
            } else if (is<Snapshot>(task)) {
                const index = this.results.take();
                if (index === null) {
                    this.results.take();
                    this.results.put(null);
                } else {
                    task.save(frame, rows, index);
                }
            } else if (is<ConvertInput>(task)) {
                const source = rows.expressions.at(task.input);
                const input = this.results.take();
                const value = widenInput(frame, source, source.type, task.to, input);
                this.results.put(deliver(frame, source.node, value, task.mode, new ProofOnly()));
            } else if (is<CopiedInput>(task)) {
                const input = this.results.take();
                this.results.put(task.finish(frame, rows, input));
            } else if (is<JobInput>(task)) {
                const input = this.results.take();
                this.results.put(task.finish(frame, rows, input));
            } else if (is<CloneInput>(task)) {
                this.results.finish(frame, rows, task);
            } else if (is<Finish>(task)) {
                const op = rows.expressions.at(task.visit.id).meaning;
                if (is<Choice | ShortCircuit>(op)) {
                    this.select(frame, rows, task.visit, op, null);
                } else {
                    this.results.finish(frame, rows, task);
                }
            } else if (is<Project>(task)) {
                this.project(frame, rows, task);
            } else if (is<Selection>(task)) {
                this.select(frame, rows, task.project.visit, task.choice, task);
            } else if (is<Computed>(task)) {
                const root = this.results.take();
                const project = task.project;
                const value = project.finish(frame, rows, root, this.segments);
                this.results.put(value);
                const leaf = project.path.leaf;
                if (root === null) {
                    frame.occurrences.stopExpression(frame.builder, project.visit.mode ?? ownedPassing);
                } else {
                    const outer = project.path.next === null ? leaf : project.visit.id;
                    const kind = pathKind(frame, rows, outer);
                    finishKind(frame, project.visit, move(kind), value !== null);
                }
            } else if (is<Fallback>(task)) {
                this.fallback(frame, rows, task);
            } else {
                this.joined(frame, rows, task);
            }
            if (frame.stopped()) {
                return null;
            }
            this.interrupt(frame, rows);
        }
        return this.results.single();
    }
}

export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode): Taken | null {
    let work = new Expressions();
    return work.destination(frame, rows, id, mode);
}

// The read still observes initialization and loan conflicts. It creates no second owner.
function statement(frame: Frame, rows: TypedRows, id: ExpressionId): Visit {
    const row = rows.expressions.at(id);
    const kind = frame.targets.kind(row.type);
    const place = is<Read | Building | Element | Projection | View | Present>(row.meaning);
    const read = place && !kind.same(kindVoid);
    return new Visit(id, read ? readPassing : null, true, false, false);
}

export function discard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
    let work = new Expressions();
    work.discard(frame, rows, id);
}

// A call whose first input has been evaluated.
export function supplied(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
    let work = new Expressions();
    return work.supplied(frame, rows, id, first);
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    return granted(frame, rows, id, ownedPassing);
}

export function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    let work = new Expressions();
    return work.condition(frame, rows, id);
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id, mode);
}
