import { LoopBody, LoopStep } from "@core/bodies/release";
import { keywordThis } from "../tree/literal.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Block } from "@core/storage/block";
import { type Build, ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import type { Compute } from "@core/operations/compute";
import {
    Advance,
    Background,
    Element as Position,
    Produce,
    Scalar,
    BreakExit,
    Choose,
    ContinueExit,
    type Control,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    Start,
} from "@core/operations/control";
import { type EdgeWay, wayEnded, wayNo, wayYes } from "@core/bodies/edge";
import { rootScope, type ScopeId } from "@core/storage/marks";
import type { Operation, OperationId } from "@core/operations/operation";
import type { Parts } from "@core/operations/parts";
import type { SlotId } from "@core/storage/slot";
import { Split } from "@core/operations/split";
import { type Transfer, Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { appendRow, createList, type List, popRow, rowCount } from "@platform/list";
import { inputSlot } from "../layout/model/input.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { inputNote } from "./attributes.js";
import { Binding, type Label } from "../tree/binding.js";
import { Arrow, Choice, Element, type Expression, type FieldValue } from "../tree/expression.js";
import { Routine } from "../tree/routine.js";
import {
    Caught,
    Constant,
    Finalized,
    ForOf,
    If,
    Protect as Guarded,
    Raise,
    Repeat,
    Return,
    type Statement,
    Variable,
} from "../tree/statement.js";
import { build, reusesValue } from "./operations/build.js";
import { Growth } from "./operations/growth.js";
import { call, reusesInput } from "./operations/call.js";
import type { Block as NativeBlock } from "../tree/block.js";
import { unopened } from "./control/closing.js";
import { type Captured, captured, type CaptureEnd, captureEnd, install } from "./operations/closure.js";
import { compute } from "./operations/compute.js";
import {
    afterTest,
    countedStep,
    doWhile,
    headTest,
    Loops,
    separated,
    stepValue,
    unitCounter,
} from "./control/control.js";
import type { Projection } from "@program/targets/control/releases";
import { runtimeLibraryExecutor } from "../runtime/catalog.js";
import { operatorAdd, operatorCoalesce, operatorGreater, operatorLess, operatorNot } from "../tree/operator.js";
import { ListShape, SliceShape } from "../layout/model/shape.js";
import {
    unary,
    binary,
    type ExpressionId,
    integer,
    invokeMember,
    member,
    object,
    reference,
} from "./frame/expression.js";
import { Frame } from "./frame/frame.js";
import type { Homes } from "./slots/homes.js";
import { takeApart } from "./operations/parts.js";
import { operand, Stored, taken } from "./values/place.js";
import { Plan } from "./slots/plan.js";
import type { Region } from "@program/targets/control/regions";
import { assign, give, hold, keyName } from "./slots/result.js";
import { Scopes } from "./control/scope.js";
import { Source } from "./frame/source.js";
import { stepFactory } from "./control/step.js";
import { around, background, request, start, suspend, waits, type Written } from "./control/suspend.js";
import { installation, reusesObject, transfer } from "./operations/transfer.js";
import { Declarations } from "./slots/variable.js";
import { alternative } from "./control/depth.js";
import { Alternative, delivered, ended, merge, type Part } from "./control/part.js";

// The char is the code point itself. Advance before a continue can leave the round.
function character(frame: mut<Frame>, source: ExpressionId, index: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(index);
    const read = invokeMember(frame.link.tree, source, "codePointAt", inputs);
    const code = frame.keep(read, "code");
    const limit = integer(frame.link.tree, 65535);
    const wide = binary(frame.link.tree, operatorGreater, code, limit);
    const two = integer(frame.link.tree, 2);
    const one = integer(frame.link.tree, 1);
    const width = frame.link.tree.expressions.add(new Choice(wide, two, one));
    const next = binary(frame.link.tree, operatorAdd, index, width);
    assign(frame, index, next);
    return code;
}

// Translates the operations of one body in their order.
class Writer {
    frame: mut<Frame, frame>;
    private readonly source: borrow<Source, source>;
    private readonly projection: borrow<Projection, plan>;
    private scopes: origins<Scopes, source | plan>;
    private readonly homes: borrow<Homes, plan>;
    private readonly declarations: Declarations;
    private loops: Loops;
    private growth: Growth;
    private index: Id<Binding> | null;
    private iteration: Constant | null;
    private out: Id<Binding> | null;

    constructor(frame: mut<Frame>, source: Source, plan: Plan) {
        this.frame = frame;
        this.source = source;
        this.projection = plan.projection;
        this.homes = plan.homes;
        this.declarations = new Declarations(source, plan.levels, plan.homes);
        this.scopes = new Scopes(source, plan.projection);
        this.iteration = null;
        this.index = null;
        this.growth = new Growth(source);
        this.loops = new Loops(source.code.body.loopCount());
        this.out = null;
    }

    parameters(this: mut<Writer>): IdList<Binding> {
        let result = new IdList<Binding>();
        const rows = this.source.code.body.inputs;
        const count = this.needed();
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.source.code.body.at(rows, position);
            if (position === 0 && this.source.layout.classes.method(this.source.body)) {
                const receiver = this.frame.link.tree.expressions.add(keywordThis);
                hold(this.frame, this.source, slot, receiver);
                continue;
            }
            const name = this.source.name(slot);
            const binding = this.frame.link.tree.bindings.add(new Binding(name));
            inputNote(this.frame.link.tree, this.source, position, binding);
            result.append(binding);
            if (!this.homes.written(slot)) {
                this.frame.settle(binding);
            }
            const value = reference(this.frame.link.tree, binding);
            hold(this.frame, this.source, slot, value);
            if (!this.source.addressed(slot)) {
                continue;
            }
            const second = this.frame.link.tree.bindings.add(new Binding(keyName(name)));
            result.append(second);
            if (!this.homes.written(slot)) {
                this.frame.settle(second);
            }
            const key = reference(this.frame.link.tree, second);
            this.frame.storage.setKey(slot, key);
        }
        if (this.source.returnsKey()) {
            const out = this.frame.link.tree.bindings.add(new Binding("key_out"));
            result.append(out);
            this.out = out;
        }
        if (this.source.layout.selection.needsExecutor(this.source.body)) {
            const executor = this.frame.link.tree.bindings.add(new Binding("executor"));
            this.frame.executor = executor;
            if (this.source.program.main === null) {
                const owner = reference(this.frame.link.tree, executor);
                const fallback = this.frame.link.invoke(runtimeLibraryExecutor, new IdList<Expression>());
                const actual = binary(this.frame.link.tree, operatorCoalesce, owner, fallback);
                assign(this.frame, owner, actual);
            }
            this.frame.settle(executor);
            result.append(executor);
        }
        return move(result);
    }

    // The inputs up to the last one that has a name or that the body uses or releases. The caller gives all of them.
    private needed(): uint32 {
        const rows = this.source.code.body.inputs;
        if (this.source.returnsKey() || this.source.layout.selection.needsExecutor(this.source.body)) {
            return rows.count;
        }
        let count = rows.count;
        while (count !== 0) {
            const slot = this.source.code.body.at(rows, count - 1);
            const row = this.source.slot(slot);
            if (this.source.name(slot) !== null || this.homes.at(slot) !== null) {
                return count;
            }
            if (row.content.owned() && this.source.layout.releasing.has(row.type)) {
                return count;
            }
            count -= 1;
        }
        return count;
    }

    start(this: mut<Writer>): NativeBlock | null {
        this.scopes.routes.flags.name(this.frame);
        this.scopes.routes.prepareCatch(this.frame);
        return unopened(this.frame, this.scopes.routes);
    }

    root(this: mut<Writer>): void {
        const block = this.source.code.body.root;
        this.scope(rootScope(), block);
    }

    block(this: mut<Writer>, block: Block): void {
        this.range(block, 0, block.count);
    }

    private range(this: mut<Writer>, block: Block, first: uint32, end: uint32): void {
        const mark = this.frame.link.tree.current;
        for (let position = first; position < end; position += 1) {
            const id = this.source.code.body.operation(block, position);
            if (!this.source.code.reached(id)) {
                this.drop();
                break;
            }
            this.declarations.before(this.frame, this.source, id);
            this.operation(id);
        }
        this.frame.link.tree.from(mark);
    }

    // Whether nothing after this operation of the block is reached. A side of a branch that is not reached can be without a value.
    private ends(block: Block, position: uint32): boolean {
        const id = this.source.code.body.operation(block, position);
        return !this.source.code.completes(id);
    }

    // Only operations that are not reached would use these names and constants.
    private drop(this: mut<Writer>): void {
        while (this.frame.pending() !== 0) {
            this.frame.pop();
        }
    }

    // Takes the open expressions that the operation uses.
    private take(this: mut<Writer>, id: OperationId): void {
        const source: borrow<Source> = this.source;
        const inputs = source.code.uses(id);
        const object = this.homes.literalObject(source.code.body, id);
        let count: uint32 = 0;
        for (let position: uint32 = 0; position < inputs.count; position += 1) {
            const slot = inputSlot(source.code, source.code.use(source.code.at(inputs, position)));
            if (slot === null || (object !== null && slot.same(object))) {
                continue;
            }
            if (!source.nested(slot) && !this.homes.returned(slot)) {
                continue;
            }
            count += 1;
            if (source.addressed(slot)) {
                count += 1;
            }
        }
        this.frame.take(count);
    }

    // Whether the operation contains blocks or leaves one. Waiting and the step of a sequence can fail, as a call can.
    private structured(id: OperationId): boolean {
        const operation = this.source.code.body.row(id).operation;
        return is<Control>(operation) && !waits(operation) && !is<Advance>(operation);
    }

    private operation(this: mut<Writer>, id: OperationId): void {
        if (this.source.spared(id) || this.growth.omitted(id)) {
            return;
        }
        this.frame.link.from(this.source.program, this.source.code.body.row(id).origin);
        if (!this.structured(id)) {
            this.scopes.before(this.frame, id);
            this.simple(id);
            this.scopes.after(this.frame, id);
            return;
        }
        if (this.leaves(id)) {
            this.scopes.leaving(this.frame, id);
        }
        this.take(id);
        this.control(id);
        if (!this.leaves(id)) {
            this.scopes.after(this.frame, id);
        }
    }

    private leaves(id: OperationId): boolean {
        return is<Leave>(this.source.code.body.row(id).operation);
    }

    // Whether the operation uses a value that it takes more than once.
    private reuses(id: OperationId, operation: Operation): boolean {
        if (is<Transfer>(operation)) {
            return reusesObject(this.source, operation);
        }
        if (is<Build>(operation)) {
            return reusesValue(this.source, id, operation);
        }
        return is<Split>(operation) || (is<Call>(operation) && reusesInput(this.source, id, operation));
    }

    private simple(this: mut<Writer>, id: OperationId): void {
        if (this.homes.done(id)) {
            return;
        }
        const row = this.source.code.body.row(id);
        const operation = row.operation;
        if (this.reuses(id, operation)) {
            this.frame.flush();
        }
        this.take(id);
        if (is<Write>(operation) && this.growth.gives(id)) {
            const rows = this.growth.install(this.frame, this.source, id, operation);
            if (this.replaces(id)) {
                const store = this.frame.link.tree.block(rows);
                this.scopes.replace(this.frame, id, store);
            } else {
                for (let i: uint32 = 0; i < rows.count(); i += 1) {
                    this.frame.include(rows.at(i));
                }
            }
        } else if (is<Write>(operation) && this.replaces(id)) {
            const store = installation(this.frame, this.source, this.homes, operation);
            this.scopes.replace(this.frame, id, store);
        } else if (is<Transfer>(operation)) {
            transfer(this.frame, this.source, this.homes, id, operation);
        } else if (is<Compute>(operation)) {
            compute(this.frame, this.source, this.homes, id, operation);
        } else if (is<ClosureBuild>(operation)) {
            this.closure(operation);
        } else if (is<Build>(operation)) {
            build(this.frame, this.source, this.homes, id, operation);
        } else if (is<Parts>(operation)) {
            takeApart(this.frame, this.source, this.homes, id, operation);
        } else if (is<Call>(operation)) {
            call(this.frame, this.source, this.homes, id, this.growth);
        } else if (is<Advance>(operation)) {
            this.advance(id, operation);
        } else if (is<Start>(operation)) {
            start(this.frame, this.source, this.projection, id);
        } else if (is<Background>(operation)) {
            background(this.frame, this.source, operation);
        } else {
            suspend(this.frame, this.source, this.homes, id);
        }
    }

    // Advance names the source and the item. The loop owns its header.
    private advance(this: mut<Writer>, id: OperationId, operation: Advance): void {
        const source = taken(this.frame, this.source, operation.source);
        const item = operation.item;
        if (is<Position>(item) || is<Scalar>(item)) {
            const binding = this.index;
            if (binding === null) {
                throw new Error("Element without loop counter");
            }
            const index = reference(this.frame.link.tree, binding);
            const shape = this.source.layout.shapes.at(this.source.slot(operation.source).type);
            const counted = is<SliceShape>(shape) || (is<ListShape>(shape) && shape.packed);
            const count = member(this.frame.link.tree, source, counted ? "count" : "length");
            const end = this.part(id, wayEnded, operation.end);
            const less = binary(this.frame.link.tree, operatorLess, index, count);
            const test = unary(this.frame.link.tree, operatorNot, less);
            const block = this.frame.link.tree.block(end.statements);
            this.frame.statement(new If(test, block, null));
            if (is<Scalar>(item)) {
                const code = character(this.frame, source, index);
                give(this.frame, this.source, this.homes, item.value, new Stored(code, null));
                return;
            }
            const slot = this.homes.receiver(item.at);
            if (
                !this.source.nested(slot) &&
                !this.source.boxed(slot) &&
                !this.frame.storage.has(slot) &&
                !this.homes.returned(slot) &&
                !this.homes.written(slot)
            ) {
                this.frame.storage.place(slot, index);
            } else {
                give(this.frame, this.source, this.homes, item.at, new Stored(index, null));
            }
            return;
        }
        if (is<Produce>(item) && !this.source.implicit(operation.source)) {
            // A throwing return supersedes a body failure. Native IteratorClose
            // would keep the body failure, so let the producer action close it.
            const call = request(this.frame, source, item.waits);
            const next = this.frame.keep(call, "next");
            this.scopes.routes.flags.restore(this.frame);
            const end = this.part(id, wayEnded, operation.end);
            const test = member(this.frame.link.tree, next, "done");
            const block = this.frame.link.tree.block(end.statements);
            this.frame.statement(new If(test, block, null));
            const value = member(this.frame.link.tree, next, "value");
            give(this.frame, this.source, this.homes, item.value, new Stored(value, null));
            return;
        }
        const binding = this.frame.link.tree.bindings.add(new Binding("item"));
        this.iteration = new Constant(binding, source);
        const value = reference(this.frame.link.tree, binding);
        if (is<Produce>(item)) {
            give(this.frame, this.source, this.homes, item.value, new Stored(value, null));
        }
    }

    // The body of a closure has a frame of its own and uses the variables of this one.
    private closure(this: mut<Writer>, operation: ClosureBuild): void {
        const source: borrow<Source> = this.source;
        const code: borrow<Verified> = source.program.closure(operation.body).code;
        const inside = new Source(
            source.program,
            source.layout,
            code,
            source.layout.bodies.closure(operation.body),
            source.program.closure(operation.body).form,
        );
        const plan = new Plan(inside);
        const captures = captured(this.frame, source, inside, plan.homes, operation);
        const end = captureEnd(this.frame, inside, captures, source.program.closure(operation.body).type);
        let made: ExpressionId;
        if (source.program.kernels.deviceOnly(inside.body)) {
            made =
                end !== null
                    ? object(this.frame.link.tree, new IdList<FieldValue>())
                    : integer(this.frame.link.tree, 0);
        } else {
            const written = arrow(this.frame, inside, plan, captures, end);
            made = this.frame.link.tree.expressions.add(new Arrow(written.routine, false, written.form.waits));
        }
        const value = end !== null ? this.frame.keep(made, source.name(operation.result)) : made;
        if (end !== null) {
            end.attach(this.frame, value);
        }
        give(this.frame, source, this.homes, operation.result, new Stored(value, null));
    }

    // Whether the write releases the value that was there.
    private replaces(id: OperationId): boolean {
        return this.scopes.previousWork(id);
    }

    private control(this: mut<Writer>, id: OperationId): void {
        const operation = this.source.code.body.row(id).operation;
        if (is<Scope>(operation)) {
            this.scope(operation.mark, operation.body);
        } else if (is<Choose>(operation)) {
            this.choose(id, operation);
        } else if (is<Loop>(operation)) {
            this.loop(id, operation);
        } else if (is<Protect>(operation)) {
            this.protect(id, operation);
        } else if (is<Leave>(operation)) {
            this.leave(id, operation);
        } else {
            throw new Error("Expected an operation with blocks");
        }
    }

    private scope(this: mut<Writer>, scope: ScopeId, block: Block): void {
        this.scopes.routes.flags.declare(this.frame, scope);
        const region: borrow<Region | null> = this.projection.region(scope);
        if (region === null) {
            this.block(block);
            return;
        }
        const first = region.first;
        const after = region.after;
        this.range(block, 0, first);
        this.declarations.beforeScope(this.frame, this.source, scope);
        this.scopes.enter(this.frame, scope);
        const bindings = this.frame.link.tree.bindings.count();
        this.range(block, first, after);
        if (block.count === 0) {
            this.scopes.empty(this.frame, scope);
        }
        let body = ended(this.frame);
        const results = delivered(this.frame, body, bindings);
        this.scopes.leave(this.frame, body.statements);
        for (let position: uint32 = 0; position < results.count(); position += 1) {
            this.frame.push(results.at(position));
        }
        this.range(block, after, block.count);
    }

    private part(this: mut<Writer>, id: OperationId, way: EdgeWay, block: Block): Part {
        this.frame.enter();
        this.scopes.branch(this.frame, id, way);
        this.block(block);
        return ended(this.frame);
    }

    private choose(this: mut<Writer>, first: OperationId, branch: Choose): void {
        let open = createList<Alternative>();
        let id = first;
        let choose = branch;
        let covered: uint32 = 0;
        while (true) {
            this.growth.choose(this.frame, id);
            const test = operand(this.frame, this.source, choose.test);
            let yes = this.part(id, wayYes, choose.yes);
            const next = alternative(this.source.code, choose.no);
            if (next === choose.no.count) {
                let last = this.part(id, wayNo, choose.no);
                this.join(choose, test, yes, last, 0);
                break;
            }
            const cases: uint32 = rowCount(open) < covered ? 0 : this.source.caseCount(id);
            if (cases !== 0) {
                covered = rowCount(open) + cases;
            }
            appendRow(open, new Alternative(id, test, move(yes), this.frame.link.tree.current, cases));
            this.frame.enter();
            this.scopes.branch(this.frame, id, wayNo);
            this.range(choose.no, 0, next);
            id = this.source.code.body.operation(choose.no, next);
            this.declarations.before(this.frame, this.source, id);
            const row = this.source.code.body.row(id);
            const along = row.operation;
            if (!is<Choose>(along)) {
                throw new Error("Expected another alternative");
            }
            this.frame.link.from(this.source.program, row.origin);
            this.take(id);
            choose = along;
        }
        while (rowCount(open) !== 0) {
            this.scopes.after(this.frame, id);
            let previous = popRow(open);
            id = previous.id;
            const parent = this.source.code.body.row(id).operation;
            if (!is<Choose>(parent)) {
                throw new Error("Expected an enclosing choice");
            }
            this.frame.link.tree.from(previous.mark);
            let no = ended(this.frame);
            this.join(parent, previous.test, previous.yes, no, previous.cases);
        }
    }

    private join(
        this: mut<Writer>,
        choose: Choose,
        test: ExpressionId,
        yes: mut<Part>,
        no: mut<Part>,
        cases: uint32,
    ): void {
        const count = yes.values.count();
        const other = no.values.count();
        if ((count < other && this.completes(choose.yes)) || (other < count && this.completes(choose.no))) {
            throw new Error("Only one side of a branch has a value");
        }
        merge(this.frame, test, yes, no, cases);
    }

    private completes(block: Block): boolean {
        return block.count === 0 || !this.ends(block, block.count - 1);
    }

    private statements(this: mut<Writer>, block: Block): IdList<Statement> {
        this.frame.enter();
        this.block(block);
        return this.frame.leave();
    }

    private loopStep(this: mut<Writer>, loop: Loop, scalar: boolean): IdList<Statement> {
        // The step comes after any `continue`, and the body after any step.
        this.frame.enter();
        const counter = this.index;
        if (!scalar && counter !== null && loop.step.count !== 0) {
            const index = reference(this.frame.link.tree, counter);
            const one = integer(this.frame.link.tree, 1);
            const next = binary(this.frame.link.tree, operatorAdd, index, one);
            assign(this.frame, index, next);
        }
        this.block(loop.step);
        return this.frame.leave();
    }

    private loop(this: mut<Writer>, id: OperationId, loop: Loop): void {
        this.loops.enter(loop.mark);
        const outerIndex = this.index;
        this.index = null;
        let waitsForItem = false;
        let scalar = false;
        const first = this.source.code.request(id);
        if (first !== null) {
            const advance = this.source.code.body.row(first).operation;
            if (!is<Advance>(advance)) {
                throw new Error("Expected a loop request");
            }
            const item = advance.item;
            scalar = is<Scalar>(item);
            if (is<Position>(item) || scalar) {
                const binding = this.frame.link.tree.bindings.add(new Binding("index"));
                if (scalar || loop.step.count !== 0) {
                    const zero = integer(this.frame.link.tree, 0);
                    this.frame.statement(new Variable(binding, zero));
                }
                // A let in the header is a separate binding for each iteration.
                if (!scalar && loop.step.count === 0) {
                    this.frame.settle(binding);
                }
                this.index = binding;
            }
            if (is<Produce>(item)) {
                waitsForItem = item.waits;
            }
        }
        const index = !scalar && loop.step.count === 0 ? this.index : null;
        const header = first === null ? this.source.header(id) : null;
        const step = this.loopStep(loop, scalar);
        const value = stepValue(this.frame.link.tree, step);
        // A step that is only the test: `do … while`.
        const late =
            header !== null && is<LoopStep>(header.phase) && step.count() === 1
                ? headTest(this.frame.link.tree, step)
                : null;
        const separate = value === null && late === null && step.count() !== 0;
        const inner: Id<Label> | null = separate ? this.loops.separate(this.frame.link.tree, loop.mark) : null;
        const outer = this.iteration;
        this.iteration = null;
        this.frame.enter();
        this.block(loop.body);
        const whole = this.frame.leave();
        const iteration = this.iteration;
        this.iteration = outer;
        this.index = outerIndex;
        const leading = first !== null || (header !== null && is<LoopBody>(header.phase));
        const test = iteration === null && leading ? headTest(this.frame.link.tree, whole) : null;
        const body = test === null ? move(whole) : afterTest(whole);
        this.loops.leave();
        const label = this.loops.label(loop.mark);
        const mark = this.frame.link.tree.current;
        if (first !== null && (iteration !== null || test !== null)) {
            this.frame.link.from(this.source.program, this.source.code.body.row(first).origin);
        }
        if (iteration !== null) {
            const block = this.frame.link.tree.block(body);
            this.frame.statement(new ForOf(label, iteration.binding, iteration.value, block, waitsForItem));
        } else if (late !== null) {
            doWhile(this.frame, label, body, late);
        } else if (inner === null) {
            const stepValueHere =
                test !== null && value !== null && unitCounter(this.source, this.homes, loop)
                    ? countedStep(this.frame.link.tree, test, value)
                    : value;
            const block = this.frame.link.tree.block(body);
            this.frame.statement(new Repeat(label, test, stepValueHere, block, index));
        } else {
            const both = separated(this.frame.link.tree, inner, body, step);
            const block = this.frame.link.tree.block(both);
            this.frame.statement(new Repeat(label, test, null, block, null));
        }
        this.frame.link.tree.from(mark);
    }

    private protect(this: mut<Writer>, id: OperationId, protect: Protect): void {
        if (protect.finalizer !== null) {
            this.scopes.routes.begin(this.frame, id);
        }
        const inside = this.statements(protect.body);
        const body = this.frame.link.tree.block(inside);
        const handler = protect.handler;
        const finalizer = protect.finalizer;
        let binding: Id<Binding> | null = null;
        let handled = new IdList<Statement>();
        if (handler !== null) {
            const error = this.frame.link.tree.bindings.add(new Binding(this.source.name(handler.error)));
            binding = error;
            if (!this.homes.written(handler.error)) {
                this.frame.settle(error);
            }
            this.frame.enter();
            this.scopes.routes.pass(this.frame, error);
            const value = reference(this.frame.link.tree, error);
            if (this.source.form.waits && this.homes.read(handler.error)) {
                const converted = this.frame.link.nativeError(value);
                const result = this.frame.keep(converted, "failure");
                hold(this.frame, this.source, handler.error, result);
            } else {
                hold(this.frame, this.source, handler.error, value);
            }
            this.block(handler.body);
            handled = this.frame.leave();
        }
        const last = finalizer === null ? new IdList<Statement>() : this.statements(finalizer.body);
        const end = this.frame.link.tree.block(last);
        if (handler === null) {
            this.frame.statement(new Guarded(body, new Finalized(end)));
            return;
        }
        const caught = this.frame.link.tree.block(handled);
        this.frame.statement(new Guarded(body, new Caught(binding, caught, finalizer === null ? null : end)));
    }

    private leave(this: mut<Writer>, id: OperationId, leave: Leave): void {
        const exit = leave.exit;
        if (is<ReturnExit>(exit)) {
            this.leaveBody(id, exit.value);
        } else if (is<BreakExit>(exit)) {
            const row = this.loops.leaving(this.frame.link.tree, exit.loop);
            this.frame.statement(row);
        } else if (is<ContinueExit>(exit)) {
            const row = this.loops.next(this.frame.link.tree, exit.loop);
            this.frame.statement(row);
        } else {
            const error = taken(this.frame, this.source, exit.error);
            this.frame.statement(new Raise(error));
        }
    }

    private leaveBody(this: mut<Writer>, id: OperationId, result: SlotId | null): void {
        if (result === null) {
            // At the end of the function nothing has to be written.
            const root = this.source.code.body.root;
            const end = this.source.code.body.operation(root, root.count - 1).same(id);
            if (!end) {
                this.frame.statement(new Return(null));
            }
            return;
        }
        const direct = this.homes.returned(result) || this.source.nested(result);
        const out = this.out;
        let value = direct ? this.frame.next() : this.frame.storage.home(result);
        if (out !== null) {
            const key = direct ? this.frame.next() : this.frame.storage.key(result);
            // The base is computed before the key.
            value = this.frame.keep(value, null);
            const array = reference(this.frame.link.tree, out);
            const zero = integer(this.frame.link.tree, 0);
            const target = this.frame.link.tree.expressions.add(new Element(array, zero));
            assign(this.frame, target, key);
        }
        // Normal completion of a native constructor already delivers this.
        const receiver = this.source.form.receiver;
        if (
            receiver !== null &&
            receiver.same(result) &&
            this.source.layout.classes.maker(this.source.slot(receiver).type) !== null
        ) {
            const root = this.source.code.body.root;
            if (this.source.code.body.operation(root, root.count - 1).same(id)) {
                return;
            }
        }
        this.frame.statement(new Return(value));
    }
}

function arrow(
    frame: mut<Frame>,
    inside: Source,
    plan: Plan,
    captures: List<Captured>,
    end: CaptureEnd | null,
): Written {
    let own = new Frame(frame.link, inside.code.body.slotCount());
    install(own, captures);
    if (end !== null) {
        end.enter(own);
    }
    const written = writeBody(own, inside, plan);
    const height = own.tallest;
    frame.contain(height);
    return written;
}

// The function of the output for a body.
export function writeBody(frame: mut<Frame>, source: Source, plan: Plan): Written {
    const step = stepFactory(frame.link, source);
    if (step !== null) {
        return step;
    }
    let writer = new Writer(frame, source, plan);
    const inputs = writer.parameters();
    const end = writer.start();
    writer.root();
    const body = writer.frame.finish();
    const parameters = writer.frame.link.tree.bindings.run(inputs);
    return around(frame.link, source, plan.projection, new Routine(parameters, body), end);
}
