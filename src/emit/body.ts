import type { Prefixes } from "./operations/prefix.js";
import { internal } from "../selection/diagnostic.js";
import { wayCompleted, wayEnded, wayLeft, wayFailed, wayYes, wayNo } from "@core/bodies/edge";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { rootScope, type ScopeId } from "@core/storage/marks";
import type { Outline } from "@program/rows/outline";
import type { Closures } from "./operations/closure.js";
import { view } from "./values/view.js";
import { InterfaceBuild, ClosureBuild, ArrayBuild, ArrayFill, Begin, Complete, Join, Widen } from "@core/operations/build";
import { detach, launch, Outcomes, request, wait } from "./control/suspend.js";
import { starts, boundary, replacements, traversal } from "./control/control.js";
import { Call } from "@core/operations/call";
import { Arithmetic, Bound, Find, Compare, Convert, Not, Test, Unary } from "@core/operations/compute";
import { Advance, Element, Entry, Produce, Scalar, Start, Yield, Background, Await, Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { parts } from "./operations/parts.js";
import { Unpack, UnpackList } from "@core/operations/parts";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { is, move, type origins, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Assign, FilledObject, EmptyObject, Branch, ErrorValue, Finalized, Guarded, Handled, ReadNext, Repeat, type Statement } from "../tree/statement.js";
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

export class Writer {
    readonly frame: borrow<Frame, frame>;
    readonly ending: origins<Ending, ending>;
    private readonly closures: origins<Closures, closures>;
    private readonly outline: Outline;
    private readonly prefixes: Prefixes;

    constructor(frame: Frame, ending: owned<Ending>, closures: owned<Closures>, outline: owned<Outline>, prefixes: owned<Prefixes>) {
        this.prefixes = move(prefixes);
        this.outline = move(outline);
        this.closures = move(closures);
        this.frame = frame;
        this.ending = move(ending);
    }

    root(tree: mut<Tree>, program: Program, out: mut<IdList<Statement>>): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        const root = rootScope();
        this.ending.flags.declare(tree, this.ending.plan, root, out);
        const entry = boundary(code, root, null);
        this.ending.paths(tree, entry, false, out);
        return this.write(tree, program, code.body.root, 0, out);
    }

    private scope(block: uint32): ScopeId {
        let here = block;
        while (here !== 0) {
            const scope = this.outline.scopeOf(here);
            if (scope !== null) return scope;
            here = this.outline.spot(new Id<OperationRow>(this.outline.owner(here) - 1)).block;
        }
        return rootScope();
    }

    private write(tree: mut<Tree>, program: Program, block: Block, number: uint32, out: mut<IdList<Statement>>): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        if (block.count === 0) {
            const empty = boundary(code, this.scope(number), number);
            this.ending.paths(tree, empty, false, out);
        }
        for (let i: uint32 = 0; i < block.count; i += 1) {
            const id = code.body.operation(block, i);
            if (!code.reached(id)) continue;
            const row = code.body.row(id);
            const op = row.operation;
            if (is<Leave>(op)) {
                const exit = op.exit;
                if (is<ThrowExit>(exit)) {
                    const value = taken(tree, this.frame, program, exit.error);
                    if (value === null) return internal("thrown value", siteOf(program, row.origin));
                    out.append(tree.addStatement(new ErrorValue(value)));
                }
                this.ending.paths(tree, starts(code, id, wayLeft), false, out);
                continue;
            }
            if (is<Advance>(op)) {
                const read = this.advance(tree, program, code, id, op);
                if (is<Refusal>(read)) return read;
                out.append(tree.addStatement(read));
                if (!is<Produce>(op.item)) this.ending.paths(tree, starts(code, id, wayCompleted), false, out);
                continue;
            }
            if (is<Await | Start | Yield>(op)) {
                out.append(this.delivery(tree, program, id));
                continue;
            }
            const prepared = this.prefixes.prepare(tree, this.frame, code, id, out);
            if (is<Scope>(op)) {
                this.ending.flags.declare(tree, this.ending.plan, op.mark, out);
                const reason = this.write(tree, program, op.body, this.outline.inside(id), out);
                if (reason !== null) return reason;
            } else if (is<Write>(op)) {
                const grow = this.prefixes.replace(tree, this.frame, program, code, id);
                if (grow !== null) out.append(grow);
                this.ending.paths(tree, replacements(code, id), false, out);
            } else if (is<Begin>(op)) {
                const fields = program.fieldsOf(op.type);
                if (fields === null) return internal("object fields", siteOf(program, row.origin));
                if (fields.count === 0 && !(this.frame.assembled && this.frame.building(op.result))) {
                    out.append(tree.addStatement(new EmptyObject(this.frame.name(op.result))));
                }
            } else if (is<Complete>(op)) {
                const name = this.frame.name(op.object);
                if (tree.bindings.at(name).guarded !== 0) out.append(tree.addStatement(new FilledObject(name)));
            } else if (!prepared && !this.frame.uses.spares(id) && !is<Pin | Unpin>(op) && !(is<Bound>(op) && !op.check(this.frame.test))) {
                const statement = this.operation(tree, program, code, id);
                if (statement === null) return internal("a verified operation", siteOf(program, row.origin));
                if (is<Refusal>(statement)) return statement;
                this.output(tree, program, id, statement, out);
            }
            this.ending.paths(tree, starts(code, id, wayCompleted), false, out);
        }
        return null;
    }

    private delivery(tree: mut<Tree>, program: Program, id: OperationId): Id<Statement> {
        const delivery = wait(tree, this.ending, program, id);
        return tree.addStatement(delivery);
    }

    private output(tree: mut<Tree>, program: Program, id: OperationId, statement: Statement, out: mut<IdList<Statement>>): void {
        const code: borrow<Verified> = this.ending.code;
        const op = code.body.row(id).operation;
        const filled = this.prefixes.fill(tree, id, statement);
        const action = is<Call>(op) ? launch(tree, this.ending, program, id, filled) : filled;
        const errors = is<Call>(op) && this.ending.inputs.at(id.position) === 2 && !code.fails(id)
            ? this.ending.shortened(id) : starts(code, id, wayFailed);
        const failed = this.ending.block(tree, errors, false);
        const parameter = is<Borrow>(op) && program.types.kind(code.body.place(op.place).type).numeric()
            && !this.frame.waits && !this.frame.yields && this.frame.uses.parameter(code, op);
        if (failed === null && is<Assign>(action) && (parameter || this.frame.uses.nested(id)) && !tree.bindings.at(action.target).manual) {
            tree.substitute(action.target, action.value);
            return;
        }
        const output = tree.addStatement(action);
        if (failed === null) {
            out.append(output);
            if (is<Call | Copy | Borrow | Move>(op) && starts(code, id, wayCompleted).count() === 0) this.ending.stop(tree, out);
        } else {
            const completes = starts(code, id, wayCompleted).count() !== 0;
            out.append(tree.addStatement(new Guarded(output, failed, completes)));
        }
    }

    private operation(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): Statement | Refusal | null {
        const op = code.body.row(id).operation;
        if (is<Background>(op)) return detach(tree, this.ending, program, id);
        if (is<InterfaceBuild>(op)) return view(tree, this.frame, program, code, op);
        if (is<ClosureBuild>(op)) return this.closures.make(tree, program, code, id);
        if (is<Unpack>(op) || is<UnpackList>(op)) return parts(tree, this.frame, program, code, id);
        if (is<Split>(op)) return split(tree, this.frame, program, code, id);
        if (is<Find>(op)) return find(tree, this.frame, program, code, id);
        if (is<Bound>(op)) return bound(tree, this.frame, program, code, id);
        if (is<ArrayBuild>(op) || is<ArrayFill>(op)) return array(tree, this.frame, program, code, op);
        if (is<Test>(op)) return test(tree, this.frame, program, code, op);
        if (is<Widen>(op)) return widen(tree, this.frame, program, code, id);
        if (is<Join>(op)) return join(tree, this.frame, program, code, op);
        if (is<Call>(op)) return call(tree, this.ending, program, code, id);
        if (is<Borrow>(op) || is<Copy>(op) || is<Move>(op)) return transfer(tree, this.frame, program, code, op);
        if (is<Arithmetic>(op) || is<Compare>(op) || is<Not>(op) || is<Unary>(op) || is<Convert>(op)) return compute(tree, this.frame, program, code, id);
        if (is<Protect>(op)) return this.protectedBlock(tree, program, code, id, op);
        if (!is<Choose>(op) && !is<Loop>(op)) return null;
        let first = new IdList<Statement>();
        let second = new IdList<Statement>();
        if (is<Choose>(op)) {
            const yes = starts(code, id, wayYes);
            const no = starts(code, id, wayNo);
            if (yes.count() === 0) this.ending.stop(tree, first);
            else this.ending.paths(tree, yes, false, first);
            if (no.count() === 0) this.ending.stop(tree, second);
            else this.ending.paths(tree, no, false, second);
        }
        const number = this.outline.inside(id);
        const left = this.write(tree, program, is<Choose>(op) ? op.yes : op.body, number, first);
        if (left !== null) return left;
        const right = this.write(tree, program, is<Choose>(op) ? op.no : op.step, this.sibling(number), second);
        if (right !== null) return right;
        const a = tree.block(first);
        const b = tree.block(second);
        if (is<Loop>(op)) {
            const loop = new Repeat(op.mark.position, a, b, traversal(tree, this.frame, program, code, id));
            const source = this.frame.layout.rounds.source(this.frame.uses.body, id);
            return source === 0 ? loop : tree.visit(this.frame.first + source - 1, loop);
        }
        const condition = operand(tree, this.frame, program, code, op.test);
        if (condition === null) return null;
        return new Branch(condition, a, b);
    }

    private advance(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, op: Advance): Statement | Refusal {
        let ended = new IdList<Statement>();
        const paths = is<Produce>(op.item) ? new Outcomes(code, id) : null;
        if (paths === null) this.ending.paths(tree, starts(code, id, wayEnded), false, ended);
        else this.ending.paths(tree, paths.ended, false, ended);
        const reason = this.write(tree, program, op.end, this.outline.inside(id), ended);
        if (reason !== null) return reason;
        const exhausted = tree.block(ended);
        if (paths !== null) return request(tree, this.ending, op, paths, exhausted);
        const item = op.item;
        if (is<Element>(item)) {
            const at = this.frame.name(item.at);
            tree.bindElement(at);
            return new ReadNext(id.position, at, "element", exhausted);
        }
        if (is<Entry>(item)) return new ReadNext(id.position, this.frame.name(item.at), "entry", exhausted);
        if (is<Scalar>(item)) return new ReadNext(id.position, this.frame.name(item.value), "scalar", exhausted);
        return internal("traversal item", siteOf(program, code.body.row(id).origin));
    }

    private sibling(block: uint32): uint32 {
        const parent = this.outline.owner(block);
        let after = block + 1;
        while (after < this.outline.count() && this.outline.owner(after) !== parent) after += 1;
        return after;
    }

    private protectedBlock(tree: mut<Tree>, program: Program, code: Verified, id: OperationId, op: Protect): Statement | Refusal | null {
        let number = this.outline.inside(id);
        let rows = new IdList<Statement>();
        const inside = this.write(tree, program, op.body, number, rows);
        if (inside !== null) return inside;
        const handler = op.handler;
        const finalizer = op.finalizer;
        if (handler !== null) {
            number = this.sibling(number);
            let handlerRows = new IdList<Statement>();
            const caught = this.write(tree, program, handler.body, number, handlerRows);
            if (caught !== null) return caught;
            const body = tree.block(rows);
            const actions = tree.block(handlerRows);
            const handled = new Handled(this.frame.name(handler.error), body, actions, finalizer === null && code.completes(id));
            if (finalizer === null) return handled;
            rows = new IdList<Statement>();
            rows.append(tree.addStatement(handled));
        }
        if (finalizer === null) return null;
        let cleanup = new IdList<Statement>();
        const problem = this.write(tree, program, finalizer.body, this.sibling(number), cleanup);
        if (problem !== null) return problem;
        return new Finalized(id.position, tree.block(rows), tree.block(cleanup));
    }
}
