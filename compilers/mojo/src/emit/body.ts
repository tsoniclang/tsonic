import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Block } from "@core/storage/block";
import { Build, ClosureBuild, Complete, Join } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Compute } from "@core/operations/compute";
import {
    Advance,
    Await,
    Background,
    BreakExit,
    Choose,
    ContinueExit,
    type Exit,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    Start,
    ThrowExit,
    Yield,
} from "@core/operations/control";
import { type EdgeWay, wayClosed, wayEnded, wayNo, wayYes } from "@core/bodies/edge";
import { appendRow, createList, popRow, rowCount } from "@platform/list";
import { leavesClosing } from "./slots/access.js";
import { type LoopId, rootScope, type ScopeId } from "@core/storage/marks";
import type { Operation, OperationId } from "@core/operations/operation";
import { Parts } from "@core/operations/parts";
import type { SlotId } from "@core/storage/slot";
import { Borrow, Copy, Transfer, Write } from "@core/operations/transfer";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { fieldRun } from "../layout/class.js";
import { Binding } from "../tree/binding.js";
import { intrinsicBool } from "../tree/intrinsic.js";
import { operatorEqual, operatorOr } from "../tree/operator.js";
import {
    Assign,
    Handler,
    jumpBreak,
    Protect as Guarded,
    Raise,
    type Statement,
    Variable,
    While,
} from "../tree/statement.js";
import type { Expression } from "../tree/expression.js";
import { append } from "./values/text.js";
import { build, complete, fieldValue, grow, prepare } from "./operations/build.js";
import { deviceChoice } from "./adapters/device.js";
import { call } from "./operations/call.js";
import { closure } from "./operations/closure.js";
import { compute } from "./operations/compute.js";
import { branch, discardTest, negated, repeat } from "./control/control.js";
import { binary, type ExpressionId, integer, reference, take, truth } from "./frame/expression.js";
import { exitOf, type Guard, roundOf } from "./control/finalizer.js";
import type { Frame } from "./frame/frame.js";
import { guardedBody, resumeError, waiting } from "./values/guard.js";
import { Jumps, OpenLoop } from "./control/jump.js";
import { nativeHandler } from "./adapters/library.js";
import { operand, takeInputs, taken } from "./slots/operand.js";
import { Arm, cases, ended, goOn, merge, type Part, unreached } from "./control/part.js";
import { takeApart } from "./operations/parts.js";
import type { Plan } from "./slots/plan.js";
import { PointRange } from "./slots/point.js";
import { again, delivered, leaveBody, offer, relay, resumeExit, Round, type Walk, walkOf } from "./control/round.js";
import { Resume } from "./control/resume.js";
import { Scopes } from "./control/scope.js";
import type { Source } from "./frame/source.js";
import { caught, Declarations, house, store as storage } from "./slots/store.js";
import {
    answer,
    ask,
    background,
    finishTraversal,
    Traversal,
    headPart,
    item,
    leaveClosed,
    type Progress,
    progress,
    receive,
    wait,
} from "./control/suspend.js";
import { store, transfer } from "./operations/transfer.js";
import type { Variables } from "./slots/variable.js";
// Translates the operations of one body in their order.
export class Writer {
    frame: mut<Frame, frame>;
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    private readonly prefixes: IdList<Expression>;
    private readonly declarations: Declarations;
    private scopes: origins<Scopes, source | plan>;
    private jumps: Jumps;
    private resume: Resume;
    private progress: Progress | Traversal | null;
    constructor(frame: mut<Frame>, source: Source, plan: Plan) {
        this.progress = null;
        this.resume = new Resume(frame, plan.points.count !== 0);
        this.prefixes = plan.appends.declare(frame);
        this.frame = frame;
        this.source = source;
        this.plan = plan;
        this.declarations = new Declarations(source, plan);
        this.scopes = new Scopes(source, plan);
        this.jumps = new Jumps();
    }
    root(this: mut<Writer>): void {
        this.scopes.flags.name(this.frame);
        if (!this.frame.suspends()) {
            house(this.frame, this.source, this.plan.homes);
        }
        const block = this.source.code.body.root;
        if (this.plan.points.count !== 0) {
            const state = headPart(this.frame, "state");
            this.resume.declare(this.frame, state);
        }
        this.arrive(block);
        this.scope(rootScope(), block);
        this.scopes.close(this.frame);
        this.depart(block);
    }
    private arrive(this: mut<Writer>, block: Block): void {
        if (!this.points(block).any()) {
            return;
        }
        const first = this.source.code.body.operation(block, 0);
        this.declarations.enter(this.frame, this.source, this.plan, first);
        this.resume.enter(this.frame);
    }
    private depart(this: mut<Writer>, block: Block): void {
        if (this.points(block).any()) {
            this.resume.leave();
        }
    }
    private points(block: Block): PointRange {
        return this.plan.points.inside(this.source.code.body, block);
    }
    private block(this: mut<Writer>, block: Block): void {
        this.walk(block, false);
    }
    private walk(this: mut<Writer>, block: Block, chain: boolean): OperationId | null {
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const id = this.source.code.body.operation(block, position);
            if (!this.source.code.reached(id)) {
                while (this.frame.pending() !== 0) {
                    this.frame.pop();
                }
                return null;
            }
            if (this.source.spared(id)) {
                continue;
            }
            const operation = this.source.code.body.row(id).operation;
            this.plan.appends.mark(this.frame, this.prefixes, id);
            if (this.plan.points.within(id).any() && !is<Scope>(operation)) {
                this.suspended(id, operation);
            } else {
                this.declarations.write(this.frame, this.source, this.plan.homes, id);
                if (chain && position + 1 === block.count && is<Choose>(operation)) {
                    return id;
                }
                this.operation(id);
            }
        }
        return null;
    }
    private ends(block: Block, position: uint32): boolean {
        return this.source.completes(this.source.code.body.operation(block, position));
    }
    private completes(block: Block): boolean {
        return block.count === 0 || this.ends(block, block.count - 1);
    }
    private take(this: mut<Writer>, operation: Operation): void {
        const native =
            is<Call>(operation) && nativeHandler(this.frame.link, this.source, this.frame.current, operation);
        takeInputs(this.frame, this.source, native);
    }
    private operation(this: mut<Writer>, id: OperationId): void {
        const operation = this.source.code.body.row(id).operation;
        this.frame.current = id;
        if (is<Scope>(operation)) {
            return this.scope(operation.mark, operation.body);
        }
        if (is<Choose>(operation) || is<Loop>(operation) || is<Protect>(operation)) {
            this.scopes.close(this.frame);
            this.take(operation);
            if (is<Choose>(operation)) {
                this.choose(id, operation);
            } else if (is<Loop>(operation)) {
                this.loop(id, operation);
            } else {
                this.protect(id, operation);
            }
            this.scopes.completed(this.frame, id);
            return;
        }
        if (is<Leave>(operation)) {
            const guard = this.scopes.leaving(this.frame, id);
            this.take(operation);
            if (is<ThrowExit>(operation.exit)) {
                const error = taken(this.frame, this.source, operation.exit.error);
                return this.frame.statement(new Raise(error));
            }
            if (guard !== null && guard.terminal !== null && guard.terminal.same(id)) {
                return;
            }
            if (guard !== null) {
                return this.jumps.out(this.frame, roundOf(guard.protect));
            }
            return this.goOn(id, operation.exit);
        }
        if (is<Advance>(operation)) {
            return this.advance(id, operation);
        }
        // Neither a close nor a local reference belongs in a preceding operation's private handler.
        if (is<Yield | Borrow | Copy | Write>(operation)) {
            this.scopes.close(this.frame);
        }
        this.scopes.before(this.frame, id);
        if (this.plan.appends.skip(id)) {
            return;
        }
        if (this.plan.variables.noDescriptor(id)) {
            return this.scopes.completed(this.frame, id);
        }
        // A read of never ends after the checks. Keep the effects of the inputs, without reading an impossible value.
        if (is<Transfer | Compute>(operation) && !this.source.completes(id)) {
            this.frame.flush();
            this.take(operation);
            return unreached(this.frame);
        }
        const extension = this.plan.appends.extension(id);
        if (extension !== null && is<Write>(operation)) {
            const join = this.source.code.body.row(extension).operation;
            if (!is<Join>(join)) {
                throw new Error("Expected a prepared text suffix");
            }
            this.frame.current = extension;
            this.take(join);
            this.frame.current = id;
            append(this.frame, this.source, operation.place, join);
        } else {
            if (is<Complete>(operation) && this.plan.literals.has(id)) {
                this.frame.take(fieldRun(this.source.program, this.source.slot(operation.object).type).count);
            } else {
                this.take(operation);
            }
            this.simple(id, operation);
        }
        this.scopes.completed(this.frame, id);
    }
    private simple(this: mut<Writer>, id: OperationId, operation: Operation): void {
        const source: borrow<Source> = this.source;
        const variables: borrow<Variables> = this.plan.variables;
        if (this.plan.appends.giving(id)) {
            prepare(this.frame, source, variables, id);
        } else if (this.plan.literals.has(id)) {
            this.literal(operation);
        } else if (is<Write>(operation)) {
            const growing = this.plan.appends.grows(id);
            const marker = this.plan.appends.marker(this.prefixes, id);
            const first = this.frame.written();
            if (!growing || marker !== null) {
                store(this.frame, source, this.plan, this.scopes, operation);
            }
            if (growing) {
                grow(this.frame, source, operation, marker, first);
            }
        } else if (is<Transfer>(operation)) {
            transfer(this.frame, source, variables, operation);
        } else if (is<Compute>(operation)) {
            compute(this.frame, source, variables, id, operation);
        } else if (is<Call>(operation)) {
            call(this.frame, source, variables, id, operation);
        } else if (is<Start>(operation) && source.running) {
            return;
        } else if (is<Yield>(operation)) {
            offer(this.frame, source, this.scopes, this.jumps, operation);
        } else if (is<Background>(operation)) {
            background(this.frame, source, operation);
        } else if (is<ClosureBuild>(operation)) {
            closure(this.frame, source, variables, operation);
        } else if (is<Build>(operation)) {
            build(this.frame, source, variables, operation);
        } else if (is<Parts>(operation)) {
            takeApart(this.frame, source, variables, id, operation);
        } else {
            throw new Error("Expected an operation without blocks");
        }
    }
    private literal(this: mut<Writer>, operation: Operation): void {
        const source: borrow<Source> = this.source;
        const variables: borrow<Variables> = this.plan.variables;
        if (is<Write>(operation)) {
            return fieldValue(this.frame, source, operation, this.plan.literals);
        }
        if (is<Complete>(operation)) {
            complete(this.frame, source, variables, this.plan.literals, operation);
        }
    }
    private scope(this: mut<Writer>, scope: ScopeId, block: Block): void {
        this.scopes.flags.declare(this.frame, scope);
        this.block(block);
        if (block.count === 0) {
            return;
        }
        const last = this.source.code.body.operation(block, block.count - 1);
        if (this.scopes.end(this.frame, last)) {
            this.leaveBody(last, null);
        }
    }
    private part(this: mut<Writer>, id: OperationId, way: EdgeWay, block: Block): Part {
        this.frame.enter();
        this.arrive(block);
        this.scopes.on(this.frame, id, way);
        this.block(block);
        return this.finishPart(id, block);
    }
    private finishPart(this: mut<Writer>, id: OperationId, block: Block): Part {
        // Such a way cannot be taken, and Mojo does not see that.
        if (this.completes(block) && !this.source.completes(id)) {
            unreached(this.frame);
        }
        this.scopes.close(this.frame);
        this.depart(block);
        return ended(this.frame);
    }
    private selected(this: mut<Writer>, id: OperationId, choose: Choose, test: ExpressionId): boolean {
        const device = deviceChoice(this.frame.link, id);
        const yes = device ?? this.scopes.singleWay(id);
        if (yes === null) {
            return false;
        }
        if (device === null) {
            discardTest(this.frame, test);
        }
        this.group(id, null);
        const part = yes ? this.part(id, wayYes, choose.yes) : this.part(id, wayNo, choose.no);
        goOn(this.frame, part);
        return true;
    }
    private choose(this: mut<Writer>, first: OperationId, choice: Choose): void {
        let pending = createList<Arm>();
        let id = first;
        let current = choice;
        while (true) {
            const test = operand(this.frame, this.source, current.test);
            if (this.selected(id, current, test)) {
                if (!id.same(first)) {
                    this.scopes.completed(this.frame, id);
                }
                break;
            }
            let ordered =
                id.same(first) && !this.plan.points.within(id).any()
                    ? cases(this.frame, this.source, this.scopes, id, test)
                    : null;
            if (ordered !== null) {
                for (let i: uint32 = 0; i < ordered.proof.count(); i += 1) {
                    const item = ordered.proof.at(i);
                    let body = this.part(item.choice, wayYes, item.body);
                    ordered.add(this.frame, body);
                }
                const last = ordered.proof.at(ordered.proof.count() - 1);
                let rest = this.part(last.choice, wayNo, ordered.proof.otherwise);
                return ordered.finish(this.frame, rest);
            }
            const height = this.frame.height;
            const yes = this.part(id, wayYes, current.yes);
            appendRow(pending, new Arm(id, test, height, current.no, move(yes)));
            this.frame.enter();
            this.arrive(current.no);
            this.scopes.on(this.frame, id, wayNo);
            const next = this.walk(current.no, true);
            if (next === null) {
                break;
            }
            const op = this.source.code.body.row(next).operation;
            if (!is<Choose>(op)) {
                throw new Error("Expected the next choice");
            }
            id = next;
            current = op;
            this.frame.current = id;
            this.scopes.close(this.frame);
            this.take(current);
        }
        while (rowCount(pending) !== 0) {
            let arm = popRow(pending);
            let no = this.finishPart(arm.id, arm.no);
            merge(this.frame, arm.test, arm.height, arm.yes, no);
            if (!arm.id.same(first)) {
                this.scopes.completed(this.frame, arm.id);
            }
        }
    }
    private statements(this: mut<Writer>, block: Block): IdList<Statement> {
        this.frame.enter();
        this.inside(block);
        return this.frame.leave();
    }
    private inside(this: mut<Writer>, block: Block): void {
        this.arrive(block);
        this.block(block);
        this.scopes.close(this.frame);
        this.depart(block);
    }
    private loop(this: mut<Writer>, id: OperationId, loop: Loop): void {
        const walk = walkOf(this.frame, this.source, id);
        if (walk !== null) {
            return this.consume(id, loop, walk);
        }
        const outer = this.progress;
        const waits = this.plan.points.within(id).any();
        this.progress = progress(this.frame, this.source, id, waits, this.plan.projection);
        if (waits) {
            this.group(id, null);
        }
        const later = this.points(loop.step);
        const round = later.any() ? roundOf(id) : null;
        this.jumps.enter(new OpenLoop(loop.mark, loop.step, round, id));
        this.frame.enter();
        if (round !== null) {
            this.round(loop.body, round, later);
        }
        const grouped = round === null ? loop.body : loop.step;
        this.arrive(grouped);
        if (round === null) {
            this.block(loop.body);
        }
        if (round !== null || this.completes(loop.body)) {
            this.block(loop.step);
        }
        this.scopes.close(this.frame);
        this.depart(grouped);
        const body = this.frame.leave();
        this.jumps.leave();
        const whole = this.jumps.declared(this.frame, loop.mark, body);
        if (is<Traversal>(this.progress)) {
            finishTraversal(this.frame, this.progress, whole);
        } else {
            repeat(this.frame, whole, !waits && this.source.header(id));
        }
        this.progress = outer;
        this.further();
    }
    private round(this: mut<Writer>, block: Block, mark: LoopId, later: PointRange): void {
        this.jumps.enter(new OpenLoop(mark, null, null, null));
        let inside = this.statements(block);
        this.jumps.leave();
        if (this.completes(block)) {
            inside.append(this.frame.link.tree.addStatement(jumpBreak));
        }
        const whole = this.jumps.declared(this.frame, mark, inside);
        this.frame.enter();
        const all = this.frame.link.tree.block(whole);
        this.frame.statement(new While(null, all));
        this.further();
        const rounds = this.frame.leave();
        const test = this.resume.before(this.frame, later.first);
        this.frame.when(test, rounds);
    }
    private further(this: mut<Writer>): void {
        for (let position: uint32 = 0; position < this.jumps.count(); position += 1) {
            const jump = this.jumps.passing(position);
            if (jump === null) {
                continue;
            }
            const arrives = this.jumps.innermost(jump.loop);
            if (arrives) {
                this.jumps.arrive(position);
            }
            const step = this.jumps.loop(jump.loop).step;
            let rest = arrives && jump.again && step !== null ? this.statements(step) : new IdList<Statement>();
            const branch = arrives && jump.again ? again(this.frame, jump.loop) : jumpBreak;
            rest.append(this.frame.link.tree.addStatement(branch));
            const test = reference(this.frame.link.tree, jump.flag);
            this.frame.when(test, rest);
        }
    }
    private group(this: mut<Writer>, id: OperationId, declared: Statement | null): void {
        if (!this.plan.points.within(id).any()) {
            return;
        }
        this.resume.group(this.frame, declared);
        // Both the first visit and a resumed branch see declarations at the composite.
        this.declarations.write(this.frame, this.source, this.plan.homes, id);
    }
    private protect(this: mut<Writer>, id: OperationId, protect: Protect): void {
        const finalizer = protect.finalizer;
        if (finalizer !== null) {
            return this.finalized(id, protect, finalizer.body);
        }
        this.group(id, null);
        this.handled(id, protect);
    }
    private handled(this: mut<Writer>, id: OperationId, protect: Protect): void {
        const handler = this.source.handlers.enters(id) ? protect.handler : null;
        if (handler === null) {
            return this.inside(protect.body);
        }
        this.scopes.catching(id);
        const beforeClose = this.scopes.closes;
        const inside = this.statements(protect.body);
        const bypass = this.scopes.caught();
        if (bypass !== null) {
            const flag = this.frame.link.plain(intrinsicBool);
            const clear = truth(this.frame.link.tree, false);
            this.frame.statement(new Variable(bypass, flag, clear));
        }
        const later = this.points(handler.body);
        const binding = this.frame.link.tree.bindings.add(new Binding(this.source.wanted(handler.error)));
        const body = this.frame.link.tree.block(inside);
        const needed = this.plan.variables.read(handler.error) || this.plan.homes.stored(handler.error);
        // A resumable handler runs outside except. Its error can be read on
        // the first visit alone, without being live at a suspension.
        if (later.any() && this.plan.homes.stored(handler.error) && !this.plan.homes.field(handler.error)) {
            storage(this.frame, this.source, this.plan.homes, handler.error);
        }
        this.frame.enter();
        const closing =
            this.scopes.closes === beforeClose ? null : (this.frame.stop ?? headPart(this.frame, "closing"));
        if (closing !== null || bypass !== null) {
            this.pass(binding, closing, bypass);
        }
        const used = closing !== null || bypass !== null || needed;
        caught(this.frame, this.source, this.plan.homes, handler.error, binding);
        const flag = this.frame.link.tree.bindings.add(new Binding("caught"));
        if (later.any()) {
            const name = reference(this.frame.link.tree, flag);
            const yes = truth(this.frame.link.tree, true);
            this.frame.statement(new Assign(name, yes));
        } else {
            this.inside(handler.body);
        }
        const rest = this.frame.leave();
        const row = new Guarded(body, new Handler(used ? binding : null, this.frame.link.tree.block(rest)), null);
        if (!later.any()) {
            return this.frame.statement(row);
        }
        const type = this.frame.link.plain(intrinsicBool);
        const no = truth(this.frame.link.tree, false);
        this.frame.statement(new Variable(flag, type, no));
        let first = new IdList<Statement>();
        first.append(this.frame.link.tree.addStatement(row));
        const before = this.resume.before(this.frame, later.first);
        this.frame.when(before, first);
        const name = reference(this.frame.link.tree, flag);
        const among = this.resume.among(this.frame, later);
        const test = binary(this.frame.link.tree, operatorOr, name, among);
        const last = this.statements(handler.body);
        this.frame.when(test, last);
        // Mojo does not see that one of the two always leaves.
        if (!this.completes(protect.body) && !this.completes(handler.body)) {
            unreached(this.frame);
        }
    }
    private pass(
        this: mut<Writer>,
        failure: Id<Binding>,
        closing: ExpressionId | null,
        bypass: Id<Binding> | null,
    ): void {
        let test = bypass === null ? closing : reference(this.frame.link.tree, bypass);
        if (test === null) {
            return;
        }
        if (closing !== null && bypass !== null) {
            test = binary(this.frame.link.tree, operatorOr, closing, test);
        }
        const error = reference(this.frame.link.tree, failure);
        const raised = take(this.frame.link.tree, error);
        let inside = new IdList<Statement>();
        inside.append(this.frame.link.tree.addStatement(new Raise(raised)));
        this.frame.when(test, inside);
    }
    private finalized(this: mut<Writer>, id: OperationId, protect: Protect, end: Block): void {
        const last = this.points(end);
        const ends = this.completes(end);
        const guard = this.scopes.open(this.frame, id, ends, last.any());
        if (last.any()) {
            waiting(this.frame, guard, false);
        }
        this.group(id, null);
        this.jumps.enter(new OpenLoop(roundOf(id), null, null, null));
        this.frame.enter();
        if (protect.handler === null) {
            this.inside(protect.body);
        } else {
            this.handled(id, protect);
        }
        const body = this.frame.leave();
        this.jumps.leave();
        const handler = protect.handler;
        const completes = this.completes(protect.body) || (handler !== null && this.completes(handler.body));
        const left = guard.terminal === null && this.scopes.finalizers.left(id);
        const kept = guardedBody(this.frame, guard, body, left, completes);
        const whole = this.jumps.declared(this.frame, roundOf(id), kept);
        if (!last.any()) {
            waiting(this.frame, guard, left || guard.kinds > 1 || this.source.code.continuations(id).count > 1);
        }
        const round = this.frame.link.tree.block(whole);
        this.frame.enter();
        if (left) {
            this.frame.statement(new While(null, round));
        } else {
            this.frame.includeAll(whole);
        }
        const once = this.frame.leave();
        if (last.any()) {
            const before = this.resume.before(this.frame, last.first);
            this.frame.when(before, once);
        } else {
            this.frame.includeAll(once);
        }
        this.block(end);
        this.scopes.finalizers.close();
        if (ends) {
            this.behind(id, guard);
        }
    }
    private behind(this: mut<Writer>, id: OperationId, guard: Guard): void {
        const way = guard.way;
        resumeError(this.frame, this.scopes, guard);
        for (let position: uint32 = 0; position < this.scopes.finalizers.count(); position += 1) {
            const row = this.scopes.finalizers.row(position);
            if (row.fails || !row.protect.same(id)) {
                continue;
            }
            this.frame.enter();
            const next = this.scopes.resume(this.frame, row);
            const edge = row.edge;
            if (edge === null) {
                throw new Error("Expected a saved transfer");
            }
            if (next !== null) {
                this.jumps.out(this.frame, roundOf(next.protect));
            } else if (edge.way.same(wayClosed)) {
                leaveClosed(this.frame);
            } else {
                const exit = exitOf(this.source.code.body, edge.operation);
                this.goOn(edge.operation, exit);
            }
            const inside = this.frame.leave();
            if (way === null) {
                return this.frame.includeAll(inside);
            }
            const number = integer(this.frame.link.tree, row.number);
            const binaryRow = binary(this.frame.link.tree, operatorEqual, way, number);
            this.frame.when(binaryRow, inside);
        }
        if (!this.source.completes(id)) {
            unreached(this.frame);
        }
    }
    // The last continuation has no further finalizer.
    private goOn(this: mut<Writer>, id: OperationId, exit: Exit): void {
        if (is<ReturnExit>(exit)) {
            return this.leaveBody(id, exit.value);
        }
        if (is<BreakExit>(exit)) {
            const owner = this.jumps.loop(exit.loop).operation;
            if (owner !== null && leavesClosing(this.source.code, id)) {
                this.resume.arrive(
                    this.frame,
                    this.plan.points.within(owner),
                    this.plan.testsAfter(this.source, owner),
                );
            }
            return this.jumps.out(this.frame, exit.loop);
        }
        if (!is<ContinueExit>(exit)) {
            throw new Error("Expected a way that is no error");
        }
        const loop = this.jumps.loop(exit.loop);
        const owner = loop.operation;
        if (owner !== null && leavesClosing(this.source.code, id)) {
            this.resume.arrive(this.frame, this.plan.points.within(owner), true);
        }
        const round = loop.round;
        if (round !== null) {
            return this.jumps.out(this.frame, round);
        }
        if (!this.jumps.innermost(exit.loop)) {
            return this.jumps.start(this.frame, exit.loop, true);
        }
        // Mojo goes on with the test, so the step comes first.
        const step = loop.step;
        if (step !== null) {
            this.block(step);
        }
        const next = again(this.frame, exit.loop);
        this.frame.statement(next);
    }
    private suspended(this: mut<Writer>, id: OperationId, operation: Operation): void {
        this.frame.current = id;
        this.scopes.close(this.frame);
        if (is<Start | Await | Yield | Advance>(operation)) {
            return this.point(id, operation);
        }
        this.take(operation);
        if (is<Choose>(operation)) {
            this.chooseAgain(id, operation);
        } else if (is<Loop>(operation)) {
            this.loop(id, operation);
        } else if (is<Protect>(operation)) {
            this.protect(id, operation);
        }
        this.scopes.completed(this.frame, id);
        this.resume.behind(this.frame, this.plan.points.follows(id) ? this.plan.points.within(id).last : null);
    }
    private chooseAgain(this: mut<Writer>, id: OperationId, choose: Choose): void {
        const value = operand(this.frame, this.source, choose.test);
        if (this.selected(id, choose, value)) {
            return;
        }
        const flag = this.frame.link.tree.bindings.add(new Binding("taken"));
        const name = reference(this.frame.link.tree, flag);
        this.frame.statement(new Assign(name, value));
        const type = this.frame.link.plain(intrinsicBool);
        const no = truth(this.frame.link.tree, false);
        this.group(id, new Variable(flag, type, no));
        const first = this.part(id, wayYes, choose.yes);
        const second = this.part(id, wayNo, choose.no);
        const inside = this.points(choose.yes);
        const again = reference(this.frame.link.tree, flag);
        let test = again;
        if (inside.any()) {
            const among = this.resume.among(this.frame, inside);
            test = binary(this.frame.link.tree, operatorOr, again, among);
        }
        branch(this.frame, test, first.statements, second.statements);
    }
    private point(this: mut<Writer>, id: OperationId, operation: Start | Await | Yield | Advance): void {
        const number = this.plan.points.within(id).first;
        this.take(operation);
        const source: borrow<Source> = this.source;
        const starts = this.scopes.suspensions(id);
        const discard = this.scopes.pausing(this.frame, starts);
        const waits = ask(this.frame, source, operation, number, discard);
        if (waits) {
            this.resume.write(this.frame, number);
        }
        this.resume.group(this.frame, null);
        this.frame.enter();
        this.frame.enter();
        const guard = this.scopes.closed(this.frame, starts);
        if (guard === null) {
            leaveClosed(this.frame);
        } else {
            this.jumps.out(this.frame, roundOf(guard.protect));
        }
        const closing = this.frame.leave();
        const part = headPart(this.frame, "closing");
        this.frame.when(part, closing);
        if (waits) {
            wait(this.frame, number, discard);
        }
        if (this.plan.testsAfter(this.source, id)) {
            this.resume.write(this.frame, 0);
        }
        const inside = this.frame.leave();
        const here = this.resume.entry(this.frame, number);
        this.frame.when(here, inside);
        this.resume.behind(this.frame, null);
        this.declarations.write(this.frame, this.source, this.plan.homes, id);
        if (is<Advance>(operation)) {
            return this.advance(id, operation);
        }
        if (is<Await>(operation)) {
            this.scopes.before(this.frame, id);
            receive(this.frame, this.source, this.plan.variables, operation);
        }
        this.scopes.completed(this.frame, id);
    }
    private advance(this: mut<Writer>, id: OperationId, operation: Advance): void {
        if (delivered(this.frame, this.source, this.plan.variables, operation)) {
            return this.scopes.completed(this.frame, id);
        }
        this.scopes.before(this.frame, id);
        if (!this.plan.points.within(id).any()) {
            this.take(operation);
        }
        const source: borrow<Source> = this.source;
        const current = this.progress;
        if (is<Traversal>(current)) {
            return this.scopes.completed(this.frame, id);
        }
        const found = answer(this.frame, source, operation, current);
        this.scopes.close(this.frame);
        this.frame.enter();
        this.scopes.on(this.frame, id, wayEnded);
        this.block(operation.end);
        this.scopes.close(this.frame);
        const end = this.frame.leave();
        this.frame.current = id;
        this.frame.when(found.ended, end);
        item(this.frame, this.source, this.plan.variables, operation, found.value);
        this.scopes.completed(this.frame, id);
    }
    private leaveBody(this: mut<Writer>, id: OperationId, result: SlotId | null): void {
        leaveBody(this.frame, this.source, this.plan.variables, id, result);
    }
    private runRound(this: mut<Writer>, loop: Loop, walk: Walk): ExpressionId {
        if (walk.relay !== null) {
            return relay(this.frame, this.source, this.scopes, this.jumps, walk);
        }
        const round = new Round(this.frame, this.source, walk, loop);
        this.block(loop.body);
        this.scopes.close(this.frame);
        const delivery = round.finish(this.frame, this.source, this.scopes, walk);
        resumeExit(this.frame, this.source, walk, delivery);
        return round.boundary.stopped;
    }
    private consume(this: mut<Writer>, id: OperationId, loop: Loop, walk: Walk): void {
        const request = this.source.code.body.row(walk.id).operation;
        if (!is<Advance>(request)) {
            throw new Error("Missing request");
        }
        this.jumps.enter(new OpenLoop(loop.mark, loop.step, null, id));
        const stopped = this.runRound(loop, walk);
        this.frame.enter();
        this.scopes.on(this.frame, walk.id, wayEnded);
        this.block(request.end);
        const ended = this.frame.leave();
        const exhausted = negated(this.frame.link.tree, stopped);
        this.frame.when(exhausted, ended);
        this.frame.statement(jumpBreak);
        const body = this.frame.leave();
        this.jumps.leave();
        const whole = this.jumps.declared(this.frame, loop.mark, body);
        repeat(this.frame, whole, false);
        this.further();
    }
}
