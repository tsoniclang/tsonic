import { bindArm } from "./values/stable.js";

import type { ExternalKey } from "@core/storage/key";
import { kindNever } from "@types/domains/domains";
import { exhaustive } from "./frame/choices.js";
import type { Branch as OrderedArm, Chain } from "@program/reads/chain";
import { Forms } from "./types/typing.js";
import { Fields, emptyValue, joinParts } from "./values/build.js";
import { Literal } from "../tree/literal.js";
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
import {
    InterfaceBuild,
    ClosureBuild,
    ArrayBuild,
    ArrayFill,
    Begin,
    Complete,
    Join,
    Widen,
} from "@core/operations/build";
import { detach, launch, Outcomes, request, wait } from "./control/suspend.js";
import { subject, starts, boundary, replacements, traversal } from "./control/control.js";
import { Call } from "@core/operations/call";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "@core/operations/compute";
import {
    Advance,
    Element,
    Produce,
    Scalar,
    Start,
    Yield,
    Background,
    Await,
    Choose,
    Leave,
    Loop,
    Protect,
    Scope,
    ThrowExit,
} from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { parts } from "./operations/parts.js";
import { Unpack, UnpackList } from "@core/operations/parts";
import { Split } from "@core/operations/split";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { LoopBody } from "@core/bodies/release";
import { is, move, type origins, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import {
    Evaluate,
    Assign,
    Match,
    MatchArm,
    Branch,
    Choice,
    exitChoice,
    Group,
    ErrorValue,
    Finalized,
    Guarded,
    Handled,
    ReadNext,
    Repeat,
    LoopHead,
    type Statement,
} from "../tree/statement.js";
import { Address, type Expression, Lent, TextValue, type VariantPath } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Frame } from "./frame/frame.js";
import type { Ending } from "./releases/ending.js";
import { call } from "./operations/call.js";
import { compute } from "./operations/compute.js";
import { transfer } from "./operations/transfer.js";

import { bound, split } from "./operations/list.js";
import { array } from "./values/array.js";
import { type Constant, TextConstant } from "@core/storage/constant";
import { constant } from "./values/constant.js";
import { tag, test, widen } from "./values/union.js";
import { join } from "./values/text.js";
import { taken, operand } from "./slots/operand.js";

function pattern(
    tree: mut<Tree>,
    forms: Forms,
    code: Verified,
    arm: OrderedArm,
    value: Id<Expression>,
): Id<Expression> | VariantPath | null {
    const key = arm.key;
    if (is<Id<Constant>>(key)) {
        const row = forms.program.value(key);
        if (is<TextConstant>(row)) {
            return tree.expressions.add(new TextValue(row.value, false));
        }
        return constant(tree, forms, key);
    }
    const address = tree.expressions.at(value);
    if (!is<Address>(address)) {
        return null;
    }
    const loan = is<Lent>(tree.expressions.at(address.place));
    return tag(tree, forms, code.body.place(arm.value).type, key, loan);
}

export class Writer {
    readonly frame: borrow<Frame, frame>;
    readonly ending: origins<Ending, ending>;
    private readonly closures: origins<Closures, closures>;
    private readonly outline: Outline;
    private readonly prefixes: Prefixes;

    constructor(
        frame: Frame,
        ending: owned<Ending>,
        closures: owned<Closures>,
        outline: owned<Outline>,
        prefixes: owned<Prefixes>,
    ) {
        this.prefixes = move(prefixes);
        this.outline = move(outline);
        this.closures = move(closures);
        this.frame = frame;
        this.ending = move(ending);
    }

    root(tree: mut<Tree>, out: mut<IdList<Statement>>): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        const root = rootScope();
        this.ending.flags.declare(tree, this.ending.plan, root, out);
        const entry = boundary(code, root, null);
        this.ending.paths(tree, entry, false, out);
        return this.write(tree, code.body.root, 0, out);
    }

    private scope(block: uint32): ScopeId {
        let here = block;
        while (here !== 0) {
            const scope = this.outline.scopeOf(here);
            if (scope !== null) {
                return scope;
            }
            here = this.outline.spot(new Id<OperationRow>(this.outline.owner(here) - 1)).block;
        }
        return rootScope();
    }

    private write(tree: mut<Tree>, block: Block, number: uint32, out: mut<IdList<Statement>>): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        if (block.count === 0) {
            const empty = boundary(code, this.scope(number), number);
            this.ending.paths(tree, empty, false, out);
        }
        return this.rows(tree, block, 0, block.count, out);
    }

    private rows(
        tree: mut<Tree>,
        block: Block,
        first: uint32,
        end: uint32,
        out: mut<IdList<Statement>>,
    ): Refusal | null {
        const program: borrow<Program> = this.ending.program;
        const code: borrow<Verified> = this.ending.code;
        const outer = tree.activeArm;
        let next = first;
        for (let i = first; i < end; i += 1) {
            if (i >= next && outer === null) {
                tree.activeArm = null;
                next = bindArm(tree, this.ending, block, i, out);
            }
            const id = code.body.operation(block, i);
            if (!code.reached(id) || this.frame.uses.choices.prepared(id)) {
                continue;
            }
            const row = code.body.row(id);
            const op = row.operation;
            if (is<Leave>(op)) {
                const reason = this.leave(tree, id, op, out);
                if (reason !== null) {
                    return reason;
                }
                continue;
            }
            if (is<Advance>(op)) {
                const read = this.advance(tree, program, code, id, op);
                if (is<Refusal>(read)) {
                    return read;
                }
                out.append(tree.addStatement(read));
                if (!is<Produce>(op.item)) {
                    this.ending.paths(tree, starts(code, id, wayCompleted), false, out);
                }
                continue;
            }
            if (is<Await | Start | Yield>(op)) {
                out.append(this.delivery(tree, program, id));
                continue;
            }
            const prepared = this.prefixes.prepare(tree, this.frame, code, id, out);
            if (is<Scope>(op)) {
                this.ending.flags.declare(tree, this.ending.plan, op.mark, out);
                const reason = this.write(tree, op.body, this.outline.inside(id), out);
                if (reason !== null) {
                    return reason;
                }
            } else if (is<Write>(op)) {
                this.replace(tree, id, out);
            } else if (is<Begin>(op)) {
                const count = this.frame.uses.fieldsAt(id);
                if (count !== null && count > 0) {
                    this.ending.paths(tree, starts(code, id, wayCompleted), false, out);
                    const reason = this.assemble(tree, block, i, count, out);
                    if (reason !== null) {
                        return reason;
                    }
                    i += count;
                    continue;
                }
                this.empty(tree, program, op, out);
            } else if (is<Complete>(op)) {
                const name = this.frame.name(op.object);
                if (tree.bindings.at(name).parts !== null) {
                    const forms = new Forms(program, this.frame.layout);
                    const result = joinParts(tree, forms, name, code.body.slot(op.object).type, true);
                    out.append(tree.addStatement(new Assign(name, result)));
                }
            } else if (
                !prepared &&
                !this.frame.uses.spares(id) &&
                !is<Pin | Unpin>(op) &&
                !(is<Bound>(op) && !op.check(this.frame.test))
            ) {
                const statement = this.operation(tree, program, code, id);
                if (statement === null) {
                    return internal("a verified operation", siteOf(program, row.origin));
                }
                if (is<Refusal>(statement)) {
                    return statement;
                }
                this.output(tree, program, id, statement, out);
            }
            this.ending.paths(tree, starts(code, id, wayCompleted), false, out);
        }
        tree.activeArm = outer;
        return null;
    }

    private assemble(
        tree: mut<Tree>,
        block: Block,
        first: uint32,
        count: uint32,
        out: mut<IdList<Statement>>,
    ): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        const op = code.body.row(code.body.operation(block, first)).operation;
        if (!is<Begin>(op)) {
            return internal("a construction start", null);
        }
        let fields = new Fields();
        for (let j: uint32 = 1; j <= count; j += 1) {
            const write = code.body.operation(block, first + j);
            const reason = this.field(tree, write, fields);
            if (reason !== null) {
                return reason;
            }
        }
        fields.assemble(tree, this.ending.program, this.frame, op, out);
        return null;
    }

    private replace(tree: mut<Tree>, id: OperationId, out: mut<IdList<Statement>>): void {
        const code: borrow<Verified> = this.ending.code;
        const grow = this.prefixes.replace(tree, this.frame, this.ending.program, code, id);
        if (grow !== null) {
            out.append(grow);
        }
        this.ending.paths(tree, replacements(code, id), false, out);
    }

    private field(tree: mut<Tree>, id: OperationId, fields: mut<Fields>): Refusal | null {
        const code: borrow<Verified> = this.ending.code;
        const program: borrow<Program> = this.ending.program;
        const row = code.body.row(id);
        const op = row.operation;
        const field = this.frame.uses.literalField(id);
        if (field === null || !is<Write>(op)) {
            return internal("a construction input", siteOf(program, row.origin));
        }
        this.replace(tree, id, fields.work);
        const value = taken(tree, this.frame, program, op.value);
        if (value === null) {
            return internal("a field operand", siteOf(program, row.origin));
        }
        fields.input(field, value);
        this.ending.paths(tree, starts(code, id, wayCompleted), false, fields.work);
        return null;
    }

    private leave(tree: mut<Tree>, id: OperationId, op: Leave, out: mut<IdList<Statement>>): Refusal | null {
        const exit = op.exit;
        const code: borrow<Verified> = this.ending.code;
        if (is<ThrowExit>(exit)) {
            const value = taken(tree, this.frame, this.ending.program, exit.error);
            if (value === null) {
                return internal("thrown value", siteOf(this.ending.program, code.body.row(id).origin));
            }
            out.append(tree.addStatement(new ErrorValue(value)));
        }
        this.ending.paths(tree, starts(code, id, wayLeft), false, out);
        return null;
    }

    private empty(tree: mut<Tree>, program: Program, op: Begin, out: mut<IdList<Statement>>): void {
        const fields = program.fieldsOf(op.type);
        if (fields === null || fields.count !== 0 || (this.frame.assembled && this.frame.building(op.result))) {
            return;
        }
        const value = emptyValue(tree, program, this.frame, op);
        out.append(tree.addStatement(new Assign(this.frame.name(op.result), value)));
    }

    private delivery(tree: mut<Tree>, program: Program, id: OperationId): Id<Statement> {
        const delivery = wait(tree, this.ending, program, id);
        return tree.addStatement(delivery);
    }

    private output(
        tree: mut<Tree>,
        program: Program,
        id: OperationId,
        statement: Statement,
        out: mut<IdList<Statement>>,
    ): void {
        const code: borrow<Verified> = this.ending.code;
        const op = code.body.row(id).operation;
        const filled = this.prefixes.fill(tree, id, statement);
        const action = is<Call>(op) ? launch(tree, this.ending, program, id, filled) : filled;
        const failedCall =
            !is<Call>(op) || this.frame.layout.selection.failures.operation(program, this.frame.uses.body, id);
        const errors = failedCall
            ? starts(code, id, wayFailed)
            : this.ending.inputs.at(id.position) === 2
              ? this.ending.shortened(id)
              : null;
        if (errors !== null && errors.count() !== 0) {
            const completes = starts(code, id, wayCompleted).count() !== 0;
            const failed = completes && this.ending.propagates(errors) ? null : this.ending.block(tree, errors, false);
            const output = tree.addStatement(action);
            out.append(tree.addStatement(new Guarded(output, failed, completes)));
            return;
        }
        if (
            is<Copy>(op) &&
            is<Assign>(action) &&
            starts(code, id, wayCompleted).count() === 0 &&
            program.types.kind(code.body.slot(op.result).type).same(kindNever)
        ) {
            // A checked read with no value has no destination to initialize.
            let terminal = new Evaluate(action.value);
            terminal.stops = true;
            out.append(tree.addStatement(terminal));
            return;
        }
        if (
            is<Copy>(op) &&
            is<Assign>(action) &&
            starts(code, id, wayCompleted).count() === 0 &&
            program.types.kind(code.body.slot(op.result).type).same(kindNever)
        ) {
            // A checked read with no value has no destination to initialize.
            let terminal = new Evaluate(action.value);
            terminal.stops = true;
            out.append(tree.addStatement(terminal));
            return;
        }
        if (
            is<Copy>(op) &&
            is<Assign>(action) &&
            starts(code, id, wayCompleted).count() === 0 &&
            program.types.kind(code.body.slot(op.result).type).same(kindNever)
        ) {
            // A checked read with no value has no destination to initialize.
            let terminal = new Evaluate(action.value);
            terminal.stops = true;
            out.append(tree.addStatement(terminal));
            return;
        }
        if (
            is<Copy>(op) &&
            is<Assign>(action) &&
            starts(code, id, wayCompleted).count() === 0 &&
            program.types.kind(code.body.slot(op.result).type).same(kindNever)
        ) {
            // A checked read with no value has no destination to initialize.
            let terminal = new Evaluate(action.value);
            terminal.stops = true;
            out.append(tree.addStatement(terminal));
            return;
        }
        if (
            is<Copy>(op) &&
            is<Assign>(action) &&
            starts(code, id, wayCompleted).count() === 0 &&
            program.types.kind(code.body.slot(op.result).type).same(kindNever)
        ) {
            // A checked read with no value has no destination to initialize.
            let terminal = new Evaluate(action.value);
            terminal.stops = true;
            out.append(tree.addStatement(terminal));
            return;
        }
        if (is<Assign>(action) && !tree.bindings.at(action.target).manual) {
            const value = tree.expressions.at(action.value);
            const nested = this.frame.uses.nested(id) && (!is<Copy>(op) || !is<Address>(value));
            if (nested || (is<Address>(value) && this.fixed(tree, program, code, id))) {
                tree.substitute(action.target, action.value);
                return;
            }
        }
        if (is<Call>(op) && is<Evaluate>(action) && starts(code, id, wayCompleted).count() === 0) {
            const target = this.frame.layout.selection.index.target(this.frame.uses.body, id, op);
            if (
                is<Id<ExternalKey>>(target) &&
                program.types.kind(program.external(target).signature.result).same(kindNever)
            ) {
                let terminal = new Evaluate(action.value);
                terminal.stops = true;
                out.append(tree.addStatement(terminal));
                return;
            }
        }
        out.append(tree.addStatement(action));
        if (is<Call | Copy | Borrow | Move>(op) && starts(code, id, wayCompleted).count() === 0) {
            this.ending.stop(tree, out);
        }
    }

    private fixed(tree: Tree, program: Program, code: Verified, id: OperationId): boolean {
        const root = this.frame.uses.fixed(program, code, id, this.frame.layout);
        if (root === null || this.frame.building(root)) {
            return false;
        }
        const binding = tree.bindings.at(this.frame.name(root));
        return !binding.manual && binding.capture === null;
    }

    private operation(tree: mut<Tree>, program: Program, code: Verified, id: OperationId): Statement | Refusal | null {
        const op = code.body.row(id).operation;
        if (is<Background>(op)) {
            return detach(tree, this.ending, program, id);
        }
        if (is<InterfaceBuild>(op)) {
            return view(tree, this.frame, program, code, op);
        }
        if (is<ClosureBuild>(op)) {
            return this.closures.make(tree, program, code, id);
        }
        if (is<Unpack>(op) || is<UnpackList>(op)) {
            return parts(tree, this.frame, program, code, id);
        }
        if (is<Split>(op)) {
            return split(tree, this.frame, program, code, id);
        }
        if (is<Bound>(op)) {
            return bound(tree, this.frame, program, code, id);
        }
        if (is<ArrayBuild>(op) || is<ArrayFill>(op)) {
            return array(tree, this.frame, program, code, op);
        }
        if (is<Test>(op)) {
            return test(tree, this.frame, program, code, op);
        }
        if (is<Widen>(op)) {
            return widen(tree, this.frame, program, code, id);
        }
        if (is<Join>(op)) {
            return join(tree, this.frame, program, code, op);
        }
        if (is<Call>(op)) {
            return call(tree, this.ending, program, code, id);
        }
        if (is<Borrow>(op) || is<Copy>(op) || is<Move>(op)) {
            return transfer(tree, this.frame, program, code, id);
        }
        if (is<Arithmetic>(op) || is<Compare>(op) || is<Not>(op) || is<Unary>(op) || is<Convert>(op)) {
            return compute(tree, this.frame, program, code, id);
        }
        if (is<Choose>(op)) {
            const head = this.frame.uses.choices.head(id);
            if (head !== null) {
                return this.match(tree, program, code, this.frame.uses.choices.at(head));
            }
        }
        if (is<Protect>(op) || is<Choose>(op)) {
            // Rust requires a named jump across an intervening labelled block.
            const enclosing = tree.directLoop;
            if (is<Protect>(op) || this.following(code, op.no) !== null) {
                tree.directLoop = 0;
            }
            const result = is<Protect>(op)
                ? this.protectedBlock(tree, code, id, op)
                : this.choices(tree, program, code, id);
            tree.directLoop = enclosing;
            return result;
        }
        return is<Loop>(op) ? this.repeat(tree, program, code, id, op) : null;
    }

    private repeat(
        tree: mut<Tree>,
        program: Program,
        code: Verified,
        id: OperationId,
        op: Loop,
    ): Statement | Refusal | null {
        const label = op.mark.position;
        const traversalLoop = code.request(id) !== null;
        const enclosing = tree.openLoop(label, !traversalLoop && op.step.count === 0);
        const repeating = tree.repeating;
        const source = this.frame.layout.rounds.source(this.frame.uses.body, id);
        tree.repeating = source === 0;
        tree.loopDepth += 1;
        const grant = this.frame.uses.condition(code, id);
        let prepare = new IdList<Statement>();
        let condition: Id<Expression> | null = null;
        let first = new IdList<Statement>();
        let second = new IdList<Statement>();
        const number = this.outline.inside(id);
        if (grant !== null && is<LoopBody>(grant.phase) && code.completes(id)) {
            const scope = code.body.row(grant.scope).operation;
            const branch = code.body.row(grant.choice).operation;
            if (!is<Scope>(scope) || !is<Choose>(branch)) {
                return null;
            }
            this.ending.flags.declare(tree, this.ending.plan, scope.mark, prepare);
            const reason = this.rows(tree, scope.body, 0, scope.body.count - 1, prepare);
            if (reason !== null) {
                return reason;
            }
            condition = operand(tree, this.frame, program, code, branch.test);
            if (condition === null) {
                return null;
            }
            const test = tree.expressions.at(condition);
            if (prepare.count() === 0 && is<Literal>(test) && test.type.name === "bool" && test.bits.word3 !== 0) {
                condition = null;
            }
            const left = this.rows(tree, op.body, 1, op.body.count, first);
            if (left !== null) {
                return left;
            }
        } else {
            const left = this.write(tree, op.body, number, first);
            if (left !== null) {
                return left;
            }
        }
        const right = this.write(tree, op.step, this.sibling(number), second);
        if (right !== null) {
            return right;
        }
        tree.directLoop = enclosing;
        const a = tree.block(first);
        const b = tree.block(second);
        tree.loopDepth -= 1;
        tree.repeating = repeating;
        const head = new LoopHead(tree.block(prepare), condition, tree.outer(label), tree.step(label));
        const loop = new Repeat(label, a, b, traversal(tree, this.frame, program, code, id), head);
        return source === 0 ? loop : tree.visit(this.frame.first + source - 1, loop);
    }

    private match(tree: mut<Tree>, program: Program, code: Verified, run: Chain): Statement | Refusal | null {
        const value = subject(tree, this.frame, program, code, run.at(0));
        if (value === null) {
            return null;
        }
        const forms = new Forms(program, this.frame.layout);
        let arms = new IdList<MatchArm>();
        for (let i: uint32 = 0; i < run.count(); i += 1) {
            const arm = run.at(i);
            const key = pattern(tree, forms, code, arm, value);
            if (key === null) {
                return null;
            }
            const yes = starts(code, arm.choice, wayYes);
            let body = new IdList<Statement>();
            if (yes.count() === 0) {
                this.ending.stop(tree, body);
            } else {
                this.ending.paths(tree, yes, false, body);
            }
            const reason = this.write(tree, arm.body, this.outline.inside(arm.choice), body);
            if (reason !== null) {
                return reason;
            }
            const block = tree.block(body);
            arms.append(tree.arms.add(new MatchArm(key, block)));
        }
        const last = run.at(run.count() - 1).choice;
        const no = starts(code, last, wayNo);
        if (exhaustive(program, code, run)) {
            return new Match(value, tree.arms.run(arms), null);
        }
        let other = new IdList<Statement>();
        if (no.count() === 0) {
            this.ending.stop(tree, other);
        } else {
            this.ending.paths(tree, no, false, other);
        }
        const reason = this.write(tree, run.otherwise, this.sibling(this.outline.inside(last)), other);
        if (reason !== null) {
            return reason;
        }
        const fallback = tree.block(other);
        return new Match(value, tree.arms.run(arms), fallback);
    }

    private following(code: Verified, block: Block): OperationId | null {
        if (block.count === 0) {
            return null;
        }
        const id = code.body.operation(block, block.count - 1);
        return code.reached(id) && this.frame.uses.choices.head(id) === null && is<Choose>(code.body.row(id).operation)
            ? id
            : null;
    }

    private rejoin(code: Verified, arm: Block, ends: IdList<Statement>, out: mut<IdList<Statement>>): boolean {
        if (arm.count !== 0 && !code.completes(code.body.operation(arm, arm.count - 1))) {
            return false;
        }
        // Completed visits the inner choices first. The enclosing writer
        // supplies the completed edge of the first choice after the label.
        for (let i = ends.count(); i > 0; i -= 1) {
            out.append(ends.at(i - 1));
        }
        return true;
    }

    // Keep the false edge and its preparation in the enclosing block.
    // A taken branch skips the remaining tests even when its body rejoins.
    private choices(tree: mut<Tree>, program: Program, code: Verified, first: OperationId): Statement | Refusal | null {
        let id = first;
        let labelled = false;
        let chain = new IdList<Statement>();
        let ends = new IdList<Statement>();
        const empty = tree.block(new IdList<Statement>());
        while (true) {
            const op = code.body.row(id).operation;
            if (!is<Choose>(op)) {
                return null;
            }
            const yes = starts(code, id, wayYes);
            const no = starts(code, id, wayNo);
            let takenArm = new IdList<Statement>();
            let other = new IdList<Statement>();
            if (yes.count() === 0) {
                this.ending.stop(tree, takenArm);
            } else {
                this.ending.paths(tree, yes, false, takenArm);
            }
            if (no.count() === 0) {
                this.ending.stop(tree, other);
            } else {
                this.ending.paths(tree, no, false, other);
            }
            const number = this.outline.inside(id);
            const left = this.write(tree, op.yes, number, takenArm);
            if (left !== null) {
                return left;
            }
            const next = this.following(code, op.no);
            const right =
                next === null
                    ? this.write(tree, op.no, this.sibling(number), other)
                    : this.rows(tree, op.no, 0, op.no.count - 1, other);
            if (right !== null) {
                return right;
            }
            const condition = operand(tree, this.frame, program, code, op.test);
            if (condition === null) {
                return null;
            }
            if (next === null && id.same(first)) {
                return new Branch(condition, tree.block(takenArm), tree.block(other));
            }
            if (!id.same(first)) {
                const steps = this.ending.block(tree, starts(code, id, wayCompleted), false);
                if (steps !== null && steps.count !== 0) {
                    ends.append(tree.addStatement(new Group(steps)));
                }
            }
            if (yes.count() !== 0 && this.rejoin(code, op.yes, ends, takenArm)) {
                labelled = true;
                takenArm.append(tree.addStatement(exitChoice(first.position)));
            }
            if (next === null && no.count() !== 0) {
                this.rejoin(code, op.no, ends, other);
            }
            const body = tree.block(takenArm);
            chain.append(tree.addStatement(new Branch(condition, body, empty)));
            for (let i: uint32 = 0; i < other.count(); i += 1) {
                chain.append(other.at(i));
            }
            if (next === null) {
                return labelled ? new Choice(first.position, tree.block(chain)) : new Group(tree.block(chain));
            }
            id = next;
            this.prefixes.prepare(tree, this.frame, code, id, chain);
        }
    }

    private advance(
        tree: mut<Tree>,
        program: Program,
        code: Verified,
        id: OperationId,
        op: Advance,
    ): Statement | Refusal {
        let ended = new IdList<Statement>();
        const paths = is<Produce>(op.item) ? new Outcomes(code, id) : null;
        if (paths === null) {
            this.ending.paths(tree, starts(code, id, wayEnded), false, ended);
        } else {
            this.ending.paths(tree, paths.ended, false, ended);
        }
        const reason = this.write(tree, op.end, this.outline.inside(id), ended);
        if (reason !== null) {
            return reason;
        }
        const exhausted = tree.block(ended);
        if (paths !== null) {
            return request(tree, this.ending, op, paths, exhausted);
        }
        const item = op.item;
        if (is<Element>(item)) {
            const at = this.frame.name(item.at);
            tree.bindElement(at);
            return new ReadNext(id.position, at, "element", exhausted);
        }
        if (is<Scalar>(item)) {
            return new ReadNext(id.position, this.frame.name(item.value), "scalar", exhausted);
        }
        return internal("traversal item", siteOf(program, code.body.row(id).origin));
    }

    private sibling(block: uint32): uint32 {
        const parent = this.outline.owner(block);
        let after = block + 1;
        while (after < this.outline.count() && this.outline.owner(after) !== parent) {
            after += 1;
        }
        return after;
    }

    private protectedBlock(tree: mut<Tree>, code: Verified, id: OperationId, op: Protect): Statement | Refusal | null {
        let number = this.outline.inside(id);
        let rows = new IdList<Statement>();
        const inside = this.write(tree, op.body, number, rows);
        if (inside !== null) {
            return inside;
        }
        const handler = op.handler;
        const finalizer = op.finalizer;
        if (handler !== null) {
            number = this.sibling(number);
        }
        if (handler !== null && tree.caught(this.frame.name(handler.error))) {
            let handlerRows = new IdList<Statement>();
            const caught = this.write(tree, handler.body, number, handlerRows);
            if (caught !== null) {
                return caught;
            }
            const body = tree.block(rows);
            const actions = tree.block(handlerRows);
            const handled = new Handled(
                this.frame.name(handler.error),
                body,
                actions,
                finalizer === null && code.completes(id) && !tree.returns(body),
            );
            if (finalizer === null) {
                return handled;
            }
            rows = new IdList<Statement>();
            rows.append(tree.addStatement(handled));
        }
        if (finalizer === null) {
            return new Group(tree.block(rows));
        }
        let cleanup = new IdList<Statement>();
        const problem = this.write(tree, finalizer.body, this.sibling(number), cleanup);
        if (problem !== null) {
            return problem;
        }
        return new Finalized(id.position, tree.block(rows), tree.block(cleanup));
    }
}
