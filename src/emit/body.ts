import { Binding } from "../tree/binding.js";
import { Selection, Store, Assign } from "../tree/statement.js";
import { placeText } from "./frame/link.js";
import { Id } from "@base/identity/id";
import { type InstanceKey, type ExternalKey } from "@core/storage/key";
import { kindBoolean, kindIndex, kindEntry } from "@types/domains/domains";
import { builtLock } from "@types/builtins/operations";
import { type Slot, isTemporary } from "@core/storage/slot";
import { returnsInput } from "./operations/argument.js";
import { lendsInput, pointer } from "../layout/loan.js";
import { ElementStep, FieldStep, type PlaceId, TargetStep } from "@core/storage/place";
import { internal } from "../selection/diagnostic.js";
import { update } from "./slots/entry.js";
import { wayClosed, wayCompleted, wayLeft, wayReleased, wayFailed, wayYes, wayNo } from "@core/bodies/edge";
import { failure } from "@program/targets/exits";
import { passage } from "./control/finalizer.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Closures } from "./operations/closure.js";
import { view } from "./values/view.js";
import { InterfaceBuild, ClosureBuild, ArrayBuild, ArrayFill, Begin, Complete, Join, Widen } from "@core/operations/build";
import { detach, Suspension } from "./control/suspend.js";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Arithmetic, Bound, Find, Compare, Convert, Not, Test, Unary } from "@core/operations/compute";
import { Background, Advance, Start, Yield, Await, BreakExit, Choose, ContinueExit, Leave, Loop, Protect, ReturnExit, Scope, ThrowExit } from "@core/operations/control";
import type { Operation, OperationRow, OperationId } from "@core/operations/operation";
import { parts } from "./operations/parts.js";
import { Unpack, UnpackList } from "@core/operations/parts";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "@core/operations/transfer";
import { Block } from "@core/storage/block";
import { is, move, type origins, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { structPath } from "../layout/class.js";
import { extension } from "./slots/append.js";
import { assembled, literal } from "./slots/literal.js";
import { Address, Cloned, Load, Element, Detached, Builtin, type Expression, Method, Variable } from "../tree/expression.js";
import { FilledObject, Evaluate, ReadItem, Offer, Construction, Branch, Finalized, Handled, Pause, Resume, exitLoop, nextIteration, Repeat, Return, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Frame } from "./frame/frame.js";
import type { Ending } from "./releases/ending.js";
import { call } from "./operations/call.js";
import { compute } from "./operations/compute.js";
import { transfer } from "./operations/transfer.js";
import { find } from "./operations/map.js";
import { bound, split } from "./operations/list.js";
import { array } from "./values/array.js";
import { test, widen, widened } from "./values/union.js";
import { join } from "./values/text.js";
import { taken, operand } from "./slots/operand.js";

// Scopes with only native destruction can share the enclosing Rust block.
export class Writer {
    readonly frame: borrow<Frame, frame>;

    readonly ending: origins<Ending, ending>;

    readonly suspension: Suspension;
    readonly closures: origins<Closures, closures>;

    constructor(frame: Frame, ending: owned<Ending>, closures: owned<Closures>, suspension: owned<Suspension>) {
        this.suspension = move(suspension);
        this.closures = move(closures);
        this.frame = frame;
        this.ending = move(ending);
    }

    write(tree: mut<Tree>, program: Program, code: Verified, block: Block, out: mut<IdList<Statement>>): Refusal | null {
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = code.body.rows.operation(block, i);
            if (!code.reached(id)) return pruned(tree, out, i);
            const row: borrow<OperationRow> = code.body.rows.operations.at(id);
            const op = row.operation;
            const rest = new Block(block.first + i, block.count - i);
            const used = this.combined(tree, program, code, rest, out);
            if (is<Refusal>(used)) return used;
            if (used !== 0) {
                i += used - 1;
                closePath(tree, code, code.body.rows.operation(block, i), out);
                continue;
            }
            const building = is<Begin>(op) ? program.rows.fieldsOf(op.type) : null;
            const partial = is<Begin>(op) && (this.frame.building(op.result) ? this.frame.assembled :
                tree.bindings.at(this.frame.name(op.result)).manual && building !== null && building.count !== 0);
            if (partial || is<Pin>(op) || is<Unpin>(op) || is<Complete>(op) || (is<Bound>(op) && !op.check(this.frame.test))) {
                const refused = this.marker(tree, program, code, id, out);
                if (refused !== null) return refused;
                continue;
            }
            if (is<Begin>(op) && !this.frame.building(op.result)) {
                const object = literal(tree, this.frame, program, code, new Block(block.first + i, block.count - i));
                if (object === null) return internal("literal value", siteOf(program, row.origin));
                out.append(tree.addStatement(object.statement));
                for (let n: uint32 = 0; n < object.last; n += 1) {
                    this.ending.flags.on(tree, code.body.rows.operation(block, i + n), wayCompleted, out);
                }
                // Complete still runs through the ordinary marker path.
                i += object.last - 1;
            } else if (is<Scope>(op)) {
                this.ending.flags.declare(tree, code, op.mark, out);
                const reason = this.write(tree, program, code, op.body, out);
                if (reason !== null) return reason;
                if (this.ending.needed(id)) {
                    const end = this.ending.write(tree, program, code, id, null);
                    if (end === null) return internal("scope cleanup", siteOf(program, row.origin));
                    out.append(tree.addStatement(end));
                }
            } else {
                const statement = is<Await>(op) ? this.suspension.wait(tree, this.frame, code, block, i) : this.operation(tree, program, code, id);
                if (statement === null) return internal("a verified operation", siteOf(program, row.origin));
                if (is<Refusal>(statement)) return statement;
                const action = is<Call>(op) && !this.suspension.immediate(code, block, i)
                    ? this.suspension.launch(tree, program, code, id.position, statement) : statement;
                if (action === null) return internal("the binding for a started task", siteOf(program, row.origin));
                const end = this.ending.write(tree, program, code, id, action);
                if (end === null) return internal("conditional or failing cleanup", siteOf(program, row.origin));
                out.append(tree.addStatement(end));
                if (!is<Leave>(op)) closePath(tree, code, id, out);
            }
        }
        return null;
    }

    private combined(tree: mut<Tree>, program: Program, code: Verified, rest: Block, out: mut<IdList<Statement>>): uint32 | Refusal {
        const id = code.body.rows.operation(rest, 0);
        const op = code.body.rows.operations.at(id).operation;
        const pair = this.frame.uses.pair(id.position);
        if (pair !== 0) {
            if (is<Borrow | Widen>(op)) {
                const issue = this.marker(tree, program, code, id, out);
                return issue === null ? 1 : issue;
            }
            const loan = code.body.rows.operations.at(new Id<OperationRow>(pair - 1)).operation;
            if (!is<Copy>(op) || !is<Borrow>(loan)) return internal("input copy pair", siteOf(program, code.body.rows.operations.at(id).origin));
            // Evaluate the original place here. Only the temporary owner disappears.
            const direct = new Borrow(loan.result, op.place, loan.access, loan.view);
            const address = transfer(tree, this.frame, program, code, direct);
            if (!is<Assign>(address)) return internal("reading address", siteOf(program, code.body.rows.operations.at(id).origin));
            const from = code.body.rows.places.at(op.place).type;
            const to = code.body.rows.slots.at(loan.result).type;
            const action = from.same(to) ? address : widened(tree, this.frame, program, new Widen(loan.result, from, to, op.result), address.value);
            const end = action === null ? null : this.ending.write(tree, program, code, id, action);
            if (end === null) return internal("reading input", siteOf(program, code.body.rows.operations.at(id).origin));
            out.append(tree.addStatement(end));
            return 1;
        }
        if (is<Bound>(op) && op.check(this.frame.test)) {
            const skip = this.selection(tree, program, code, rest, out);
            if (is<Refusal>(skip)) return skip;
            return skip === 0 ? 0 : skip + 1;
        }
        if (is<Borrow>(op) && this.direct(tree, program, code, rest, op)) return 1;
        if (!is<Copy | ArrayBuild | Call | Borrow>(op)) return 0;
        const append = is<Borrow>(op) ? update(tree, this.ending, program, code, rest) : extension(tree, this.ending, program, code, rest);
        if (append === null) return 0;
        out.append(tree.addStatement(append.statement));
        return append.count;
    }

    // A computed argument already lives in a stable slot. Later arguments
    // cannot name that single-use owner. Keep their evaluations in order.
    private computed(tree: Tree, program: Program, code: Verified, loan: Borrow): boolean {
        if (!loan.access.read() || this.frame.waits || this.frame.yields) return false;
        const path = code.body.rows.places.at(loan.place);
        const root = path.root;
        if (path.steps.count !== 0 || !is<Id<Slot>>(root)) return false;
        const slot = code.body.rows.slots.at(root);
        if (!isTemporary(slot) || !slot.content.owned() || this.frame.uses.at(root.position) !== 1) return false;
        if (this.frame.building(root) || tree.bindings.at(this.frame.name(root)).manual) return false;
        const call = this.frame.uses.consumer(code, loan.result.position);
        return call !== null && consuming(program, code, call, loan);
    }

    // A retained loan always has its own address and lifetime.
    private direct(tree: mut<Tree>, program: Program, code: Verified, block: Block, loan: Borrow): boolean {
        if (block.count < 2 || this.ending.needed(code.body.rows.operation(block, 0))) return false;
        const slot = code.body.rows.slots.at(loan.result);
        if (!isTemporary(slot) || !pointer(program, slot.type, slot.content, this.frame.layout)) return false;
        const name = this.frame.name(loan.result);
        if (tree.bindings.at(name).manual) return false;
        const path = code.body.rows.places.at(loan.place);
        for (let i: uint32 = 0; i < path.steps.count; i += 1) {
            const step = code.body.rows.steps.at(code.body.rows.pool.at(path.steps, i));
            if (!is<FieldStep>(step) && !is<TargetStep>(step)) return false;
        }
        const uses = this.frame.uses.at(loan.result.position);
        if (uses === 0 || uses > 2) return false;
        if (!immediate(program, code, block, loan, uses) && !this.computed(tree, program, code, loan) &&
            !this.argument(program, code, block, loan)) return false;
        // Use the ordinary loan conversion, including interface unboxing.
        // Only the address itself may disappear, never an arm or view adapter.
        const assignment = transfer(tree, this.frame, program, code, loan);
        if (!is<Assign>(assignment)) return false;
        const address = tree.expressions.at(assignment.value);
        if (!is<Address>(address) || (address.reference && !tree.reference(name))) return false;
        const value = address.place;
        tree.namePlace(name, value);
        return true;
    }

    // The address itself has no side effects. A call may evaluate it last
    // only across other plain addresses and infallible scalar reads.
    private argument(program: Program, code: Verified, block: Block, loan: Borrow): boolean {
        const call = this.frame.uses.consumer(code, loan.result.position);
        if (call === null || !consuming(program, code, call, loan)) return false;
        if (loan.access.mutable() && !this.disjoint(code, loan, call)) return false;
        for (let i: uint32 = 1; i < block.count; i += 1) {
            const id = code.body.rows.operation(block, i);
            if (!code.reached(id)) return false;
            const op = code.body.rows.operations.at(id).operation;
            if (is<Call>(op)) return consuming(program, code, op, loan);
            if (this.ending.needed(id) || !code.facts.operations.at(id).completes) return false;
            if (!is<Borrow>(op) && !is<Copy>(op)) return false;
            const path = code.body.rows.places.at(is<Borrow>(op) ? op.place : op.place);
            if (is<Copy>(op)) {
                const kind = program.types.kind(path.type);
                if (!kind.numeric() && !kind.same(kindBoolean) && !kind.same(kindIndex) && !kind.same(kindEntry)) return false;
            }
            for (let j: uint32 = 0; j < path.steps.count; j += 1) {
                const step = code.body.rows.steps.at(code.body.rows.pool.at(path.steps, j));
                if (!is<FieldStep>(step) && !(j === 0 && is<TargetStep>(step))) return false;
            }
        }
        return false;
    }

    private disjoint(code: Verified, loan: Borrow, call: Call): boolean {
        const path = code.body.rows.places.at(loan.place);
        const root = path.root;
        if (!is<Id<Slot>>(root)) return false;
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const input = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, i));
            if (!is<Id<Slot>>(input) || input.same(loan.result)) continue;
            const other = this.frame.uses.loan(code, input.position);
            if (other === null) {
                if (input.same(root) || !code.body.rows.slots.at(input).content.owned()) return false;
                continue;
            }
            if (!separate(code, loan.place, other)) return false;
        }
        return true;
    }

    // Keep the failure edge on Bound. A pure intervening operation may still
    // read the list, so do not take the mutable reference until the access.
    private selection(tree: mut<Tree>, program: Program, code: Verified, block: Block, out: mut<IdList<Statement>>): uint32 | Refusal {
        const next = this.frame.uses.elements.following(code, block, 0, this.frame.test);
        if (next === null || this.frame.uses.pair(next.position) !== 0) return 0;
        const op = code.body.rows.operations.at(next).operation;
        let path: PlaceId;
        if (is<Copy>(op)) path = op.place;
        else if (is<Write>(op)) path = op.place;
        else return 0;
        const steps = code.body.rows.places.at(path).steps;
        if (steps.count === 0) return 0;
        const last = code.body.rows.steps.at(code.body.rows.pool.at(steps, steps.count - 1));
        const check = code.body.rows.operation(block, 0);
        if (!is<ElementStep>(last)) return 0;
        const link = last.bound;
        if (link === null || link !== check.position) return 0;
        const access = transfer(tree, this.frame, program, code, op);
        if (!is<Assign>(access) && !is<Store>(access)) return 0;
        const read = is<Assign>(access) ? access.value : access.place;
        const target = tree.expressions.at(read);
        const element = is<Cloned>(target) ? tree.expressions.at(target.value) : target;
        if (!is<Element>(element)) return 0;
        let distance: uint32 = 1;
        while (!code.body.rows.operation(block, distance).same(next)) distance += 1;
        if (distance > 1) {
            const issue = this.write(tree, program, code, new Block(block.first + 1, distance - 1), out);
            if (issue !== null) return issue;
        }
        const origin = code.body.rows.operations.at(check).origin;
        const local = tree.bindings.add(new Binding(0, "element", false, null));
        tree.markReference(local);
        const select = new Selection(local, element, placeText(program, origin));
        const edge = this.ending.write(tree, program, code, check, select);
        if (edge === null) return internal("checked element failure", siteOf(program, origin));
        out.append(tree.addStatement(edge));
        const reference = tree.expressions.add(new Variable(local));
        let value = tree.expressions.add(new Load(reference, false));
        if (is<Cloned>(target)) value = tree.expressions.add(new Cloned(value));
        const action: Statement = is<Assign>(access) ? new Assign(access.target, value) : new Store(value, access.value);
        const end = this.ending.write(tree, program, code, next, action);
        if (end === null) return internal("checked element access", siteOf(program, origin));
        out.append(tree.addStatement(end));
        return distance;
    }

    private marker(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, out: mut<IdList<Statement>>): Refusal | null {
        const row: borrow<OperationRow> = code.body.rows.operations.at(id);
        const op = row.operation;
        if (is<Complete>(op) && tree.bindings.at(this.frame.name(op.object)).guarded !== 0) {
            out.append(tree.addStatement(new FilledObject(this.frame.name(op.object))));
        }
        if (!this.ending.needed(id)) return null;
        const end = this.ending.write(tree, program, code, id, null);
        if (end === null) return internal("cleanup after a marker", siteOf(program, row.origin));
        out.append(tree.addStatement(end));
        return null;
    }

    private operation(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): Statement | Refusal | null {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (is<Background>(op)) return detach(tree, this.frame, program, code, id.position);
        if (is<Start>(op) || is<Yield>(op)) {
            if (!this.frame.yields) return null;
            if (is<Start>(op)) return new Offer(null);
            const item = taken(tree, this.frame, program, op.value);
            return item === null ? null : new Offer(item);
        }
        if (is<Advance>(op)) {
            const source = this.frame.name(op.sequence);
            let rows = new IdList<Statement>();
            const refused = this.write(tree, program, code, op.end, rows);
            if (refused !== null) return refused;
            const mode = this.suspension.cursors.at(op.sequence.position) !== 0 ? "cursor" : op.waits ? "async" : "sync";
            return new ReadItem(source, this.frame.name(op.result), tree.block(rows), mode, code.facts.operations.at(id).fails);
        }
        if (is<Begin>(op)) {
            const fields = program.rows.fieldsOf(op.type);
            if (fields === null) return null;
            return new Construction(this.frame.name(op.result), structPath(op.type), fields.count === 0);
        }
        if (is<InterfaceBuild>(op)) return view(tree, this.frame, program, code, op);
        if (is<ClosureBuild>(op)) return this.closures.make(tree, program, code, id);
        if (is<Unpack>(op) || is<UnpackList>(op)) return parts(tree, this.frame, program, code, op);
        if (is<Split>(op)) return split(tree, this.frame, program, code, id);
        if (is<Find>(op)) return find(tree, this.frame, program, code, id);
        if (is<Bound>(op)) return bound(tree, this.frame, program, code, id);
        if (is<ArrayBuild>(op) || is<ArrayFill>(op)) return array(tree, this.frame, program, code, op);
        if (is<Test>(op)) return test(tree, this.frame, program, code, op);
        if (is<Widen>(op)) return widen(tree, this.frame, program, code, op);
        if (is<Join>(op)) return join(tree, this.frame, program, code, op);
        if (is<Call>(op)) return call(tree, this.ending, program, code, id);
        if (is<Borrow>(op) || is<Copy>(op) || is<Move>(op) || is<Write>(op)) return transfer(tree, this.frame, program, code, op);
        if (is<Arithmetic>(op) || is<Compare>(op) || is<Not>(op) || is<Unary>(op) || is<Convert>(op)) return compute(tree, this.frame, program, code, id);
        return this.control(tree, program, code, id);
    }

    private control(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): Statement | Refusal | null {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (is<Leave>(op)) {
            const exit = op.exit;
            if (is<BreakExit>(exit)) return exitLoop(exit.loop.position);
            if (is<ContinueExit>(exit)) return nextIteration(exit.loop.position);
            if (is<ThrowExit>(exit)) {
                const error = taken(tree, this.frame, program, exit.error);
                if (error === null) return null;
                return new Return(error, false, true);
            }
            if (!is<ReturnExit>(exit)) return null;
            const value = exit.value;
            if (value === null) return new Return(null, this.frame.yields || this.frame.waits || code.facts.fails, false);
            if (this.frame.assembled && this.frame.building(value)) {
                const object = assembled(tree, this.frame, program, code.body.rows.slots.at(value).type);
                return new Return(object, code.facts.fails, false);
            }
            const result = tree.expressions.add(new Variable(this.frame.name(value)));
            if (this.frame.pending(code, value)) {
                const held = tree.expressions.add(new Method(result, "take"));
                return new Return(tree.expressions.add(new Method(held, "unwrap")), this.frame.yields || this.frame.waits || code.facts.fails, false);
            }
            if (this.frame.building(value) || tree.bindings.at(this.frame.name(value)).manual) {
                const name = this.frame.name(value);
                const read = tree.verified(new Method(result, "read"));
                const owner = tree.bindings.at(name).guarded === 0 ? read : tree.expressions.add(new Detached(name, null, read));
                return new Return(owner, this.frame.yields || this.frame.waits || code.facts.fails, false);
            }
            return new Return(result, this.frame.yields || this.frame.waits || code.facts.fails, false);
        }
        if (is<Protect>(op)) {
            return this.protectedBlock(tree, program, code, id, op);
        }
        if (is<Choose>(op) || is<Loop>(op)) {
            let first = new IdList<Statement>();
            let second = new IdList<Statement>();
            if (is<Choose>(op)) {
                this.ending.flags.on(tree, id, wayYes, first);
                this.ending.flags.on(tree, id, wayNo, second);
            }
            const left = this.write(tree, program, code, is<Choose>(op) ? op.yes : op.body, first);
            if (left !== null) return left;
            const right = this.write(tree, program, code, is<Choose>(op) ? op.no : op.step, second);
            if (right !== null) return right;
            const a = tree.block(first);
            const b = tree.block(second);
            if (is<Loop>(op)) return new Repeat(op.mark.position, a, b);
            const test = operand(tree, this.frame, program, code, op.test);
            if (test === null) return null;
            return new Branch(test, a, b);
        }
        return null;
    }

    private protectedBlock(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, op: Protect): Statement | Refusal | null {
        const handler = op.handler;
        const finalizer = op.finalizer;
        let protectedRows = new IdList<Statement>();
        const inside = this.write(tree, program, code, op.body, protectedRows);
        if (inside !== null) return inside;
        let body = tree.block(protectedRows);
        if (handler !== null) {
            let caught = new IdList<Statement>();
            const recovery = this.write(tree, program, code, handler.body, caught);
            if (recovery !== null) return recovery;
            const rescue = tree.block(caught);
            const handled = new Handled(this.frame.name(handler.error), body, rescue, fallsThrough(code, op.body));
            if (finalizer === null) return handled;
            let nested = new IdList<Statement>();
            nested.append(tree.addStatement(handled));
            body = tree.block(nested);
        }
        if (finalizer === null) return null;
        let cleanup = new IdList<Statement>();
        const finish = this.write(tree, program, code, finalizer.body, cleanup);
        if (finish !== null) return finish;
        const completes = fallsThrough(code, finalizer.body);
        const routes = completes ? this.routes(tree, program, code, id) : new IdList<Statement>();
        if (routes === null) return null;
        const tail = tree.block(cleanup);
        const cases = tree.block(routes);
        return new Finalized(id.position, body, tail, cases, code.facts.operations.at(id).completes);
    }

    private routes(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): IdList<Statement> | null {
        let rows = new IdList<Statement>();
        const waiting = code.facts.operations.at(id).continuations;
        for (let i: uint32 = 0; i < waiting.count; i += 1) {
            const edge = code.facts.continuations.at(code.facts.pool.at(waiting, i)).edge;
            if (edge.way.same(wayClosed)) {
                const closing = passage(this.ending.outline, code, edge, id);
                const close = this.ending.closeRoute(tree, program, code, closing, false);
                if (close === null) return null;
                let actions = new IdList<Statement>();
                actions.append(tree.addStatement(close));
                const closed = tree.block(actions);
                rows.append(tree.addStatement(new Resume(i + 1, closed)));
                continue;
            }
            if (!edge.way.same(wayFailed) && !edge.way.same(wayLeft) && !edge.way.same(wayReleased)) continue;
            if (edge.way.same(wayReleased) && !this.ending.exits.endThrows(edge.operation) &&
                !this.ending.exits.shortensThrows(edge.operation) && !this.ending.exits.replacedThrows(edge.operation)) continue;
            if (edge.way.same(wayFailed) && !code.facts.operations.at(edge.operation).fails) continue;
            const next = passage(this.ending.outline, code, edge, id);
            let body = this.ending.edge(tree, program, code, next);
            if (body === null) return null;
            const target = next.to;
            const fails = failure(code, edge);
            if (fails || target !== null) {
                const label = target === null ? null : target.position;
                body.append(tree.addStatement(new Pause(label, next.number, fails, id.position, null)));
            } else {
                const exit = this.operation(tree, program, code, edge.operation);
                if (exit === null || is<Refusal>(exit)) return null;
                body.append(tree.addStatement(exit));
            }
            const block = tree.block(body);
            rows.append(tree.addStatement(new Resume(i + 1, block)));
        }
        return move(rows);
    }
}

// A pruned arm cannot join with uninitialized result slots.
function pruned(tree: mut<Tree>, out: mut<IdList<Statement>>, index: uint32): Refusal | null {
    if (index === 0) {
        const stop = noSuccess(tree);
        out.append(tree.addStatement(stop));
    }
    return null;
}

// A fused operation has the same continuation as its last instruction.
function closePath(tree: mut<Tree>, code: Verified, last: OperationId, out: mut<IdList<Statement>>): void {
    if (code.facts.operations.at(last).completes) return;
    const stop = noSuccess(tree);
    out.append(tree.addStatement(stop));
}

function noSuccess(tree: mut<Tree>): Evaluate {
    const args = tree.expressions.run(new IdList<Expression>());
    return new Evaluate(tree.expressions.add(new Builtin("unreachable!", args, false)));
}

function fallsThrough(code: Verified, block: Block): boolean {
    return block.count === 0 || code.facts.operations.at(code.body.rows.operation(block, block.count - 1)).completes;
}

function consuming(program: Program, code: Verified, next: Call, loan: Borrow): boolean {
    const target = next.target;
    if (is<Id<InstanceKey>>(target)) {
        const form = program.rows.instances.at(target).form;
        if (form.waits || form.yields) return false;
    } else if (is<BuiltInTarget>(target)) {
        if (target.operation.effect.lends || target.operation.same(builtLock)) return false;
    } else if (!is<Id<ExternalKey>>(target)) return false;
    for (let i: uint32 = 0; i < next.inputs.count; i += 1) {
        const input = code.body.rows.taken.at(code.body.rows.pool.at(next.inputs, i));
        if (!is<Id<Slot>>(input) || !input.same(loan.result)) continue;
        if (is<Id<ExternalKey>>(target)) {
            const external = program.rows.externals.at(target);
            if (external.rules.input(i).retained || lendsInput(program, external.signature, i)) return false;
        }
        return !returnsInput(program, code, next, i);
    }
    return false;
}

function immediate(program: Program, code: Verified, block: Block, loan: Borrow, uses: uint32): boolean {
    const next = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    if (is<Call>(next) && uses === 1) return consuming(program, code, next, loan);
    if (!is<Copy>(next)) return false;
    const read = code.body.rows.places.at(next.place);
    const root = read.root;
    if (!is<Id<Slot>>(root) || !root.same(loan.result) || read.steps.count === 0) return false;
    if (!is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(read.steps, 0)))) return false;
    if (uses === 1) return true;
    if (block.count < 4 || !loan.access.mutable()) return false;
    const update = code.body.rows.operations.at(code.body.rows.operation(block, 2)).operation;
    const store = code.body.rows.operations.at(code.body.rows.operation(block, 3)).operation;
    if (!is<Arithmetic>(update) || !is<Write>(store)) return false;
    const write = code.body.rows.places.at(store.place);
    const destination = write.root;
    return is<Id<Slot>>(destination) && destination.same(loan.result) && write.steps.count === 1 &&
        is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(write.steps, 0)));
}

function separate(code: Verified, a: PlaceId, b: PlaceId): boolean {
    const first = code.body.rows.places.at(a);
    const second = code.body.rows.places.at(b);
    const left = first.root;
    const right = second.root;
    if (!is<Id<Slot>>(left) || !is<Id<Slot>>(right) || !left.same(right)) return true;
    for (let i: uint32 = 0; i < first.steps.count && i < second.steps.count; i += 1) {
        const x = code.body.rows.steps.at(code.body.rows.pool.at(first.steps, i));
        const y = code.body.rows.steps.at(code.body.rows.pool.at(second.steps, i));
        if (i === 0 && is<TargetStep>(x) && is<TargetStep>(y)) continue;
        if (!is<FieldStep>(x) || !is<FieldStep>(y)) return false;
        if (x.position !== y.position) return true;
    }
    return false;
}
