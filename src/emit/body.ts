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
import { Call } from "@core/operations/call";
import { Arithmetic, Bound, Find, Compare, Convert, Not, Test, Unary } from "@core/operations/compute";
import { Background, Advance, Start, Yield, Await, BreakExit, Choose, ContinueExit, Leave, Loop, Protect, ReturnExit, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { parts } from "./operations/parts.js";
import { Unpack, UnpackList } from "@core/operations/parts";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "@core/operations/transfer";
import { Block } from "@core/storage/block";
import { is, move, type origins, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { structPath } from "../layout/class.js";
import { extension } from "./slots/append.js";
import { assembled, literal } from "./slots/literal.js";
import { Detached, Builtin, type Expression, Method, Variable } from "../tree/expression.js";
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
import { test, widen } from "./values/union.js";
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
            const row = code.body.rows.operations.at(id);
            const op = row.operation;
            if (is<Borrow>(op) && op.access.mutable() && block.count - i >= 9) {
                const action = update(tree, this.ending, program, code, new Block(block.first + i, 9));
                if (action !== null) {
                    out.append(tree.addStatement(action));
                    i += 8;
                    continue;
                }
            }
            if (is<Copy>(op) || is<ArrayBuild>(op) || is<Call>(op)) {
                const append = extension(tree, this.ending, program, code, new Block(block.first + i, block.count - i));
                if (append !== null) {
                    out.append(tree.addStatement(append.statement));
                    i += append.count - 1;
                    continue;
                }
            }
            const building = is<Begin>(op) ? program.rows.fieldsOf(op.type) : null;
            const partial = is<Begin>(op) && (this.frame.building(op.result) ? this.frame.fields !== 0 : tree.bindings.at(this.frame.name(op.result)).manual)
                && building !== null && building.count !== 0;
            if (partial || is<Pin>(op) || is<Unpin>(op) || is<Complete>(op) || (is<Bound>(op) && !op.check(this.frame.test))) {
                const refused = this.marker(tree, program, code, id, out);
                if (refused !== null) return refused;
                continue;
            }
            if (is<Begin>(op) && !this.frame.building(op.result)) {
                const object = literal(tree, this.frame, program, code, new Block(block.first + i, block.count - i));
                if (object === null) return unsupported("RUST", "literal value", siteOf(program, row.origin));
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
                    if (end === null) return unsupported("RUST", "scope cleanup", siteOf(program, row.origin));
                    out.append(tree.addStatement(end));
                }
            } else {
                const statement = is<Await>(op) ? this.suspension.wait(tree, this.frame, code, block, i) : this.operation(tree, program, code, id);
                if (statement === null) return unsupported("RUST", "operation in a function", siteOf(program, row.origin));
                if (is<Refusal>(statement)) return statement;
                const action = is<Call>(op) && !this.suspension.immediate(code, block, i)
                    ? this.suspension.launch(tree, program, code, id.position, statement) : statement;
                if (action === null) return unsupported("RUST", "started task at a library boundary", siteOf(program, row.origin));
                const end = this.ending.write(tree, program, code, id, action);
                if (end === null) return unsupported("RUST", "conditional or failing cleanup", siteOf(program, row.origin));
                out.append(tree.addStatement(end));
                if (!is<Leave>(op) && !code.facts.operations.at(id).completes) {
                    const stop = noSuccess(tree);
                    out.append(tree.addStatement(stop));
                }
            }
        }
        return null;
    }

    private marker(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, out: mut<IdList<Statement>>): Refusal | null {
        const row = code.body.rows.operations.at(id);
        const op = row.operation;
        if (is<Complete>(op) && tree.bindings.at(this.frame.name(op.object)).guarded !== 0) {
            out.append(tree.addStatement(new FilledObject(this.frame.name(op.object))));
        }
        if (!this.ending.needed(id)) return null;
        const end = this.ending.write(tree, program, code, id, null);
        if (end === null) return unsupported("RUST", "cleanup after a marker", siteOf(program, row.origin));
        out.append(tree.addStatement(end));
        return null;
    }

    private operation(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): Statement | Refusal | null {
        const op = code.body.rows.operations.at(id).operation;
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
            return new ReadItem(source, this.frame.name(op.result), tree.block(rows), op.waits, code.facts.operations.at(id).fails);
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
        const op = code.body.rows.operations.at(id).operation;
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
            if (this.frame.fields !== 0 && this.frame.building(value)) {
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
                const read = tree.expressions.add(new Method(result, "read"));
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

function noSuccess(tree: mut<Tree>): Evaluate {
    const args = tree.expressions.run(new IdList<Expression>());
    return new Evaluate(tree.expressions.add(new Builtin("unreachable!", args, false)));
}

function fallsThrough(code: Verified, block: Block): boolean {
    return block.count === 0 || code.facts.operations.at(code.body.rows.operation(block, block.count - 1)).completes;
}
