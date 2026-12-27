import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Block } from "@core/storage/block";
import { type Build, ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import type { Compute } from "@core/operations/compute";
import { Advance, Background, BreakExit, Choose, ContinueExit, type Control, Leave, Loop, Protect, ReturnExit, Scope, Start } from "@core/operations/control";
import { type EdgeWay, wayEnded, wayNo, wayYes } from "@core/bodies/edge";
import { rootScope, type ScopeId } from "@core/storage/marks";
import type { Operation, OperationId } from "@core/operations/operation";
import type { Parts } from "@core/operations/parts";
import type { SlotId } from "@core/storage/slot";
import { Split } from "@core/operations/split";
import { type Transfer, Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import type { List } from "@platform/list";
import { Inputs } from "@core/bodies/inputs";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { runtimeErrorFrom } from "../runtime/catalog.js";
import { inputNote } from "./attributes.js";
import { Binding, type Label } from "../tree/binding.js";
import { Arrow, Element, type FieldValue } from "../tree/expression.js";
import { Routine } from "../tree/routine.js";
import { Caught, Constant, Finalized, ForOf, If, Protect as Guarded, Raise, Return, type Statement } from "../tree/statement.js";
import { build, finish, reusesValue } from "./operations/build.js";
import { call, reusesInput } from "./operations/call.js";
import { Closing } from "./control/closing.js";
import { type Captured, captured, install, owns, setRelease } from "./operations/closure.js";
import { compute } from "./operations/compute.js";
import { afterTest, countedStep, doWhile, headTest, Loops, Walks, repeat, separated, stepValue, unitCounter } from "./control/control.js";
import type { Exits } from "@program/targets/exits";
import { type ExpressionId, integer, member, object, reference } from "./frame/expression.js";
import { Frame } from "./frame/frame.js";
import type { Homes } from "./slots/homes.js";
import type { Outline } from "@program/rows/outline";
import { takeApart } from "./operations/parts.js";
import { operand, Stored, taken } from "./values/place.js";
import { Plan } from "./slots/plan.js";
import { finallyForm } from "@program/targets/regions";
import { assign, give, hold, keyName } from "./slots/result.js";
import { Scopes } from "./control/scope.js";
import { Source } from "./frame/source.js";
import { around, background, request, start, suspend, waits, type Written } from "./control/suspend.js";
import { replace, Replacement, reusesObject, transfer, writtenValue } from "./operations/transfer.js";
import { Declarations } from "./slots/variable.js";
import { delivered, ended, merge, type Part } from "./control/part.js";

// Translates the operations of one body in their order.
class Writer {
    frame: mut<Frame, frame>;
    private readonly source: borrow<Source, source>;
    private readonly exits: borrow<Exits, plan>;
    private readonly outline: borrow<Outline, plan>;
    private scopes: origins<Scopes, source | plan>;
    private closing: Closing;
    private readonly homes: borrow<Homes, plan>;
    private readonly declarations: Declarations;
    private inputs: Inputs;
    private loops: Loops;
    private readonly walks: Walks;
    // The item and iterable of the current loop, supplied by its Advance.
    private iteration: Constant | null;
    // Where a returned loan puts its key.
    private out: Id<Binding> | null;

    constructor(frame: mut<Frame>, source: Source, plan: Plan) {
        this.frame = frame;
        this.source = source;
        this.exits = plan.exits;
        this.outline = plan.outline;
        this.homes = plan.homes;
        this.declarations = new Declarations(source, plan.levels, plan.homes);
        this.scopes = new Scopes(source, plan.outline, plan.exits, plan.regions);
        this.closing = new Closing(source, plan.outline, plan.exits);
        this.inputs = new Inputs();
        this.iteration = null;
        this.walks = new Walks(source, plan.homes);
        this.loops = new Loops(source.code.body.rows.loops.count());
        this.out = null;
    }

    // The parameters. A loan with a key has two, and a returned key has a place after them.
    parameters(this: mut<Writer>): IdList<Binding> {
        let result = new IdList<Binding>();
        const rows = this.source.code.body.inputs;
        const count = this.needed();
        for (let position: uint32 = 0; position < count; position += 1) {
            const slot = this.source.code.body.rows.pool.at(rows, position);
            const name = this.source.name(slot);
            const binding = this.frame.link.tree.bindings.add(new Binding(name));
            inputNote(this.frame.link.tree, this.source, position, binding);
            result.append(binding);
            if (!this.homes.written(slot)) this.frame.settle(binding);
            const value = reference(this.frame.link.tree, binding);
            hold(this.frame, this.source, slot, value);
            if (!this.source.keyed(slot)) continue;
            const second = this.frame.link.tree.bindings.add(new Binding(keyName(name)));
            result.append(second);
            if (!this.homes.written(slot)) this.frame.settle(second);
            const key = reference(this.frame.link.tree, second);
            this.frame.storage.setKey(slot, key);
        }
        if (this.source.returnsKey()) {
            const out = this.frame.link.tree.bindings.add(new Binding("key_out"));
            result.append(out);
            this.out = out;
        }
        return move(result);
    }

    // The inputs up to the last one that has a name or that the body uses or releases. The caller gives all of them.
    private needed(): uint32 {
        const rows = this.source.code.body.inputs;
        if (this.source.returnsKey()) return rows.count;
        let count = rows.count;
        while (count !== 0) {
            const slot = this.source.code.body.rows.pool.at(rows, count - 1);
            const row = this.source.slot(slot);
            if (this.source.name(slot) !== null || this.homes.at(slot) !== null) return count;
            if (row.content.owned() && this.source.layout.releasing.has(row.type)) return count;
            count -= 1;
        }
        return count;
    }

    start(this: mut<Writer>): void {
        this.scopes.flags.name(this.frame);
        this.closing.declare(this.frame);
    }

    root(this: mut<Writer>): void {
        const block = this.source.code.body.root;
        this.scope(rootScope(), block);
    }

    block(this: mut<Writer>, block: Block): void { this.range(block, 0, block.count); }

    private range(this: mut<Writer>, block: Block, first: uint32, end: uint32): void {
        const mark = this.frame.link.tree.current;
        for (let position = first; position < end; position += 1) {
            const id = this.source.code.body.rows.operation(block, position);
            if (!this.source.code.reached(id)) {
                this.drop();
                break;
            }
            if (this.walks.omitted(id)) continue;
            this.declarations.before(this.frame, this.source, id);
            this.operation(id);
        }
        this.frame.link.tree.from(mark);
    }

    // Whether nothing after this operation of the block is reached. A side of a branch that is not reached can be without a value.
    private ends(block: Block, position: uint32): boolean {
        const id = this.source.code.body.rows.operation(block, position);
        return !this.source.code.facts.operations.at(id).completes;
    }

    // Only operations that are not reached would use these names and constants.
    private drop(this: mut<Writer>): void {
        while (this.frame.pending() !== 0) this.frame.pop();
    }

    // Takes the open expressions that the operation uses.
    private take(this: mut<Writer>, id: OperationId): void {
        const source: borrow<Source> = this.source;
        this.inputs.read(source.code.body.rows, source.code.body.rows.operations.at(id).operation);
        let count: uint32 = 0;
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            const slot = this.inputs.at(position).slot;
            if (!source.nested(slot)) continue;
            count += 1;
            if (source.keyed(slot)) count += 1;
        }
        this.frame.take(count);
    }

    // Whether the operation contains blocks or leaves one. Waiting and the step of a sequence can fail, as a call can.
    private structured(id: OperationId): boolean {
        const operation = this.source.code.body.rows.operations.at(id).operation;
        return is<Control>(operation) && !waits(operation) && !is<Advance>(operation);
    }

    private operation(this: mut<Writer>, id: OperationId): void {
        if (this.source.spared(id)) return;
        this.frame.link.from(this.source.program, this.source.code.body.rows.operations.at(id).origin);
        if (!this.structured(id)) {
            this.scopes.before(this.frame, id);
            this.simple(id);
            this.scopes.after(this.frame, id);
            return;
        }
        if (this.leaves(id)) this.scopes.leaving(this.frame, id);
        this.take(id);
        this.control(id);
        if (!this.leaves(id)) this.scopes.after(this.frame, id);
    }

    private leaves(id: OperationId): boolean { return is<Leave>(this.source.code.body.rows.operations.at(id).operation); }

    // Whether the operation uses a value that it takes more than once.
    private reuses(operation: Operation): boolean {
        if (is<Transfer>(operation)) return reusesObject(this.source, operation);
        if (is<Build>(operation)) return reusesValue(this.source, operation);
        return is<Split>(operation) || (is<Call>(operation) && reusesInput(this.source, operation));
    }

    private simple(this: mut<Writer>, id: OperationId): void {
        if (this.homes.done(id)) return;
        const row = this.source.code.body.rows.operations.at(id);
        const operation = row.operation;
        if (this.reuses(operation)) this.frame.flush();
        this.take(id);
        if (is<Write>(operation) && this.replaces(id)) {
            const value = writtenValue(this.frame, this.source, operation);
            const released = this.scopes.previous(this.frame, id);
            const change = new Replacement(value, move(released), this.scopes.previousThrows(id));
            replace(this.frame, this.source, this.homes, operation, change);
        } else if (is<Transfer>(operation)) transfer(this.frame, this.source, this.homes, id, operation);
        else if (is<Compute>(operation)) compute(this.frame, this.source, this.homes, id, operation);
        else if (is<ClosureBuild>(operation)) this.closure(operation);
        else if (is<Build>(operation)) build(this.frame, this.source, this.homes, id, operation);
        else if (is<Parts>(operation)) takeApart(this.frame, this.source, this.homes, id, operation);
        else if (is<Call>(operation)) call(this.frame, this.source, this.homes, id, this.outline);
        else if (is<Advance>(operation)) this.advance(id, operation);
        else if (is<Start>(operation)) start(this.frame, this.source, this.exits, id);
        else if (is<Background>(operation)) background(this.frame, this.source, this.outline, id, operation);
        else suspend(this.frame, this.source, this.homes, this.closing, id);
    }

    // const next = sequence.next(); if (next.done) { … } and then next.value. The block leaves in every case.
    private advance(this: mut<Writer>, id: OperationId, operation: Advance): void {
        const sequence = taken(this.frame, this.source, operation.sequence);
        if (operation.waits) {
            const item = this.frame.link.tree.bindings.add(new Binding("item"));
            this.iteration = new Constant(item, sequence);
            const value = reference(this.frame.link.tree, item);
            give(this.frame, this.source, this.homes, operation.result, new Stored(value, null));
            return;
        }
        const call = request(this.frame, sequence);
        const next = this.frame.keep(call, "next");
        this.scopes.flags.restore(this.frame);
        const before = this.scopes.numbersHere();
        const end = this.part(id, wayEnded, operation.end);
        this.scopes.restore(before);
        const test = member(this.frame.link.tree, next, "done");
        const block = this.frame.link.tree.block(end.statements);
        this.frame.statement(new If(test, block, null));
        const value = member(this.frame.link.tree, next, "value");
        give(this.frame, this.source, this.homes, operation.result, new Stored(value, null));
    }

    // The body of a closure has a frame of its own and uses the variables of this one.
    private closure(this: mut<Writer>, operation: ClosureBuild): void {
        const source: borrow<Source> = this.source;
        const code: borrow<Verified> = source.program.rows.closures.at(operation.body).code;
        const inside = new Source(source.program, source.layout, code, source.layout.bodies.closure(operation.body), source.program.rows.closures.at(operation.body).form);
        const plan = new Plan(inside);
        const captures = captured(this.frame, source, inside, plan.homes, operation);
        const releasing = owns(captures);
        let made: ExpressionId;
        if (source.program.kernels.deviceOnly(inside.body)) {
            made = releasing ? object(this.frame.link.tree, new IdList<FieldValue>()) : integer(this.frame.link.tree, 0);
        } else {
            const written = arrow(this.frame, inside, plan, captures);
            made = this.frame.link.tree.expressions.add(new Arrow(written.routine, false, written.form.waits));
        }
        const value = releasing ? this.frame.keep(made, source.name(operation.result)) : made;
        if (releasing) setRelease(this.frame, inside, captures, source.slot(operation.result).type, value);
        give(this.frame, source, this.homes, operation.result, new Stored(value, null));
    }

    // Whether the write releases the value that was there.
    private replaces(id: OperationId): boolean {
        return this.source.releases.of(this.source.code.facts.operations.at(id).previous) !== 0;
    }

    private control(this: mut<Writer>, id: OperationId): void {
        const operation = this.source.code.body.rows.operations.at(id).operation;
        if (is<Scope>(operation)) this.scope(operation.mark, operation.body);
        else if (is<Choose>(operation)) this.choose(id, operation);
        else if (is<Loop>(operation)) this.loop(id, operation);
        else if (is<Protect>(operation)) this.protect(id, operation);
        else if (is<Leave>(operation)) this.leave(id, operation);
        else throw new Error("Expected an operation with blocks");
    }

    private scope(this: mut<Writer>, scope: ScopeId, block: Block): void {
        this.scopes.flags.declare(this.frame, this.source, scope);
        const region = this.scopes.region(scope);
        const count = block.count;
        if (region === null) {
            this.block(block);
            this.end(scope, block);
            return;
        }
        this.range(block, 0, region.first);
        this.declarations.beforeScope(this.frame, this.source, scope);
        this.scopes.enter(this.frame, scope, region);
        const bindings = this.frame.link.tree.bindings.count();
        this.range(block, region.first, region.last + 1);
        const whole = region.last + 1 === count;
        if (whole && region.form.same(finallyForm)) this.end(scope, block);
        let body = ended(this.frame);
        const results = delivered(this.frame, body, bindings);
        this.scopes.leave(this.frame, body.statements);
        for (let position: uint32 = 0; position < results.count(); position += 1) this.frame.push(results.at(position));
        if (whole && region.form.same(finallyForm)) return;
        this.range(block, region.last + 1, count);
        this.end(scope, block);
    }

    private end(this: mut<Writer>, scope: ScopeId, block: Block): void {
        if (block.count === 0) return;
        const last = this.source.code.body.rows.operation(block, block.count - 1);
        this.scopes.end(this.frame, scope, last);
    }

    private part(this: mut<Writer>, id: OperationId, way: EdgeWay, block: Block): Part {
        this.frame.enter();
        this.scopes.flags.on(this.frame, id, way);
        this.block(block);
        return ended(this.frame);
    }

    private choose(this: mut<Writer>, id: OperationId, choose: Choose): void {
        const test = operand(this.frame, this.source, choose.test);
        const before = this.scopes.numbersHere();
        const yes = this.part(id, wayYes, choose.yes);
        const after = this.scopes.numbersHere();
        this.scopes.restore(before);
        const no = this.part(id, wayNo, choose.no);
        // A side that does not end here has no say.
        if (!this.completes(choose.no)) this.scopes.restore(after);
        else if (this.completes(choose.yes)) this.scopes.join(after);
        const count = yes.values.count();
        const other = no.values.count();
        if (count < other && this.completes(choose.yes) || other < count && this.completes(choose.no)) {
            throw new Error("Only one side of a branch has a value");
        }
        merge(this.frame, test, move(yes), move(no));
    }

    private completes(block: Block): boolean {
        return block.count === 0 || !this.ends(block, block.count - 1);
    }

    private statements(this: mut<Writer>, block: Block): IdList<Statement> {
        this.frame.enter();
        this.block(block);
        return this.frame.leave();
    }

    private loop(this: mut<Writer>, id: OperationId, loop: Loop): void {
        this.loops.enter(loop.mark);
        this.scopes.loop(this.frame, id, loop);
        const before = this.scopes.numbersHere();
        // The step comes after any `continue`, and the body after any step.
        this.scopes.meet(id, before);
        this.frame.enter();
        this.closing.beforeStep(this.frame, loop.mark);
        const direct = this.walks.begin(this.frame, this.source, loop.mark);
        if (direct === null) this.block(loop.step);
        const step = this.frame.leave();
        const value = stepValue(this.frame.link.tree, step);
        // A step that is only the test: `do … while`.
        const late = step.count() === 1 ? headTest(this.frame.link.tree, step) : null;
        const separate = value === null && late === null && step.count() !== 0;
        const inner: Id<Label> | null = separate ? this.loops.separate(this.frame.link.tree, loop.mark) : null;
        this.scopes.meet(id, before);
        const outer = this.iteration;
        this.iteration = direct;
        this.frame.enter();
        this.block(loop.body);
        if (this.completes(loop.body)) this.scopes.again(this.frame, loop.mark);
        const whole = this.frame.leave();
        const iteration = this.iteration;
        this.iteration = outer;
        this.scopes.meet(id, before);
        const test = iteration === null && late === null ? headTest(this.frame.link.tree, whole) : null;
        const body = test === null ? move(whole) : afterTest(whole);
        this.loops.leave();
        const label = this.loops.label(loop.mark);
        if (iteration !== null) {
            const block = this.frame.link.tree.block(body);
            this.frame.statement(new ForOf(label, iteration.binding, iteration.value, block, direct === null));
        } else if (late !== null) {
            doWhile(this.frame, label, body, late);
        } else if (inner === null) {
            const stepValueHere = test !== null && value !== null && unitCounter(this.source, this.homes, loop)
                ? countedStep(this.frame.link.tree, test, value) : value;
            repeat(this.frame, label, test, stepValueHere, body);
        } else {
            const both = separated(this.frame.link.tree, inner, body, step);
            repeat(this.frame, label, test, null, both);
        }
        this.closing.afterLoop(this.frame, loop.mark);
    }

    private protect(this: mut<Writer>, id: OperationId, protect: Protect): void {
        const before = this.scopes.numbersHere();
        const inside = this.statements(protect.body);
        this.scopes.meet(id, before);
        const body = this.frame.link.tree.block(inside);
        const handler = protect.handler;
        const finalizer = protect.finalizer;
        let binding: Id<Binding> | null = null;
        let handled = new IdList<Statement>();
        if (handler !== null) {
            const error = this.frame.link.tree.bindings.add(new Binding(this.source.name(handler.error)));
            binding = error;
            if (!this.homes.written(handler.error)) this.frame.settle(error);
            this.frame.enter();
            this.closing.pass(this.frame, id, error);
            const value = reference(this.frame.link.tree, error);
            if (this.source.form.waits && this.homes.read(handler.error)) {
                const converted = this.frame.link.invoke1(runtimeErrorFrom, value);
                const result = this.frame.keep(converted, "failure");
                hold(this.frame, this.source, handler.error, result);
            } else hold(this.frame, this.source, handler.error, value);
            this.block(handler.body);
            handled = this.frame.leave();
            this.scopes.meet(id, before);
        }
        const last = finalizer === null ? new IdList<Statement>() : this.finalizer(id, finalizer.body, handler !== null);
        this.scopes.meet(id, before);
        const end = this.frame.link.tree.block(last);
        if (handler === null) {
            this.frame.statement(new Guarded(body, new Finalized(end)));
            return;
        }
        const caught = this.frame.link.tree.block(handled);
        this.frame.statement(new Guarded(body, new Caught(binding, caught, finalizer === null ? null : end)));
    }

    private finalizer(this: mut<Writer>, id: OperationId, block: Block, handled: boolean): IdList<Statement> {
        const before: uint32 = handled ? 2 : 1;
        const number = this.outline.inside(id) + before;
        this.frame.enter();
        const saved = this.scopes.save(this.frame, id, number);
        this.block(block);
        if (this.completes(block)) this.scopes.giveBack(this.frame, id, number, saved);
        return this.frame.leave();
    }

    private leave(this: mut<Writer>, id: OperationId, leave: Leave): void {
        const exit = leave.exit;
        if (is<ReturnExit>(exit)) this.leaveBody(id, exit.value);
        else if (is<BreakExit>(exit)) {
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
            const end = this.source.code.body.rows.operation(root, root.count - 1).same(id);
            if (!end) this.frame.statement(new Return(null));
            return;
        }
        if (this.homes.literal(id)) finish(this.frame, this.source, this.homes, id, result);
        const direct = this.homes.returned(result);
        const out = this.out;
        let key: ExpressionId | null = null;
        if (out !== null) key = direct ? this.frame.pop() : this.frame.storage.key(result);
        let value = direct ? this.frame.pop() : this.frame.storage.home(result);
        if (out !== null && key !== null) {
            // The base is computed before the key.
            value = this.frame.keep(value, null);
            const array = reference(this.frame.link.tree, out);
            const zero = integer(this.frame.link.tree, 0);
            const target = this.frame.link.tree.expressions.add(new Element(array, zero));
            assign(this.frame, target, key);
        }
        this.frame.statement(new Return(value));
    }
}

function arrow(frame: mut<Frame>, inside: Source, plan: Plan, captures: List<Captured>): Written {
    let own = new Frame(frame.link, inside.code.body.rows.slots.count());
    install(own, captures);
    const written = writeBody(own, inside, plan);
    const height = own.tallest;
    frame.contain(height);
    return written;
}

// The function of the output for a body.
export function writeBody(frame: mut<Frame>, source: Source, plan: Plan): Written {
    let writer = new Writer(frame, source, plan);
    const inputs = writer.parameters();
    writer.start();
    writer.root();
    const body = writer.frame.finish();
    const parameters = writer.frame.link.tree.bindings.run(inputs);
    return around(frame.link, source, plan.exits, new Routine(parameters, body));
}
