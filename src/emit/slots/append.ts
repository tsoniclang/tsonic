import type { Operation } from "@core/operations/operation";
import { projection, scalarReader } from "./lending.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { ArrayBuild, Join } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { Block } from "@core/storage/block";
import { TextConstant } from "@core/storage/constant";
import type { ExternalKey } from "@core/storage/key";
import { type Place, FieldStep, TargetStep, type PlaceId, type Taken } from "@core/storage/place";
import { Run } from "@core/storage/run";
import { isTemporary, type Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { builtByteCount, builtSlice, builtAdd, builtAppend, builtPart, type BuiltIn } from "@types/builtins/operations";
import { kindBoolean, kindList, kindString } from "@types/domains/domains";
import { Address, Builtin, type Expression } from "../../tree/expression.js";
import { Assign, Evaluate, Guarded, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { Access, place } from "../values/place.js";
import { join } from "../values/text.js";
import { call } from "../operations/call.js";
import { transfer } from "../operations/transfer.js";
import { taken } from "./operand.js";

export class Extension {
    readonly statement: Statement;
    readonly count: uint32;

    constructor(statement: Statement, count: uint32) {
        this.statement = statement;
        this.count = count;
    }
}

export function once(ending: Ending, code: Verified, id: Id<Slot>): boolean {
    return ending.uses.at(id.position) === 1 && isTemporary(code.body.rows.slots.at(id));
}

function same(code: Verified, a: PlaceId, b: PlaceId): boolean {
    if (a.same(b)) return true;
    const left: borrow<Place> = code.body.rows.places.at(a);
    const right: borrow<Place> = code.body.rows.places.at(b);
    const x = left.root;
    const y = right.root;
    return left.steps.count === 0 && right.steps.count === 0 && is<Id<Slot>>(x) && is<Id<Slot>>(y) && x.same(y);
}

// Preserve copies used to evaluate the suffix before borrowing the target.
// A call, a flag transition or an exit needs the original sequence.
function copies(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): IdList<Statement> | null {
    let out = new IdList<Statement>();
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const op: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i)).operation;
        if (!is<Copy>(op) || op.written || !once(ending, code, op.result)) return null;
        const action = transfer(tree, ending.frame, program, code, op);
        if (action === null) return null;
        out.append(tree.addStatement(action));
    }
    return move(out);
}

export function clear(ending: Ending, code: Verified, block: Block, count: uint32): boolean {
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = code.body.rows.operation(block, i);
        if (!code.reached(id) || ending.needed(id) || ending.lists.of(code.facts.operations.at(id).previous) !== 0) return false;
    }
    return true;
}

function invoke(tree: mut<Tree>, path: string, value: Id<Expression>, target: Id<Expression>): Id<Statement> {
    let args = new IdList<Expression>();
    args.append(value);
    args.append(tree.expressions.add(new Address(target, true, true)));
    const run = tree.expressions.run(args);
    const call = tree.expressions.add(new Builtin(path, run, false));
    return tree.addStatement(new Evaluate(call));
}

function apply(tree: mut<Tree>, path: string, prefix: IdList<Statement>, value: Id<Expression>, target: Id<Expression>): Statement {
    const action = invoke(tree, path, value, target);
    const before = tree.block(prefix);
    const empty = tree.block(new IdList<Statement>());
    return new Guarded(before, action, null, empty, false);
}

// Both late reads must be legal. Confinement is a separate fact from
// the external contract. Never lend through a retaining or returning call.
function confined(program: Program, code: Verified, call: Call, loan: Borrow): boolean {
    const target = call.target;
    if (!is<Id<ExternalKey>>(target) || call.inputs.count === 0) return false;
    const input = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, 0));
    if (!is<Id<Slot>>(input) || !input.same(loan.result)) return false;
    const external = program.rows.externals.at(target);
    const signature = external.signature;
    if (signature.receiver || external.rules.input(0).retained || program.types.binding(signature.origins).count() !== 0) return false;
    if (!program.rows.inputs.at(program.rows.pool.at(signature.inputs, 0)).content.read()) return false;
    const result = program.types.kind(signature.result);
    // A fresh owned string cannot carry an input loan out of this call.
    const text = result.same(kindString) && signature.content.owned();
    if (!text && !result.numeric() && !result.same(kindBoolean)) return false;
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const arg = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        const kind = program.types.kind(arg.type);
        if (arg.content.mutable() || (!kind.numeric() && !kind.same(kindBoolean))) return false;
    }
    return true;
}

function lend(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    const copy: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 0)).operation;
    const loan: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    if (!is<Copy>(copy) || !is<Borrow>(loan) || !loan.access.read() || !once(ending, code, loan.result)) return null;
    const field: borrow<Place> = code.body.rows.places.at(copy.place);
    const text = program.types.kind(field.type).same(kindString);
    if (!text && !projection(program, code, copy)) return null;
    if (text) {
        if (field.steps.count === 0 || field.steps.count > 2) return null;
        if (field.steps.count === 2 && !is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(field.steps, 0)))) return null;
        if (!is<FieldStep>(code.body.rows.steps.at(code.body.rows.pool.at(field.steps, field.steps.count - 1)))) return null;
    }
    const source: borrow<Place> = code.body.rows.places.at(loan.place);
    const root = source.root;
    if (source.steps.count !== 0 || !is<Id<Slot>>(root) || !root.same(copy.result)) return null;
    if (!ending.uses.nests(copy.result) || !ending.uses.nests(loan.result) || !clear(ending, code, block, 2)) return null;
    for (let i: uint32 = 2; i < block.count; i += 1) {
        const op: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i)).operation;
        if (is<Call>(op)) {
            if (text ? !confined(program, code, op, loan) : i !== 2 || !scalarReader(program, code, op, loan)) return null;
            const direct = new Borrow(loan.result, copy.place, loan.access, loan.view);
            const action = transfer(tree, ending.frame, program, code, direct);
            return action === null ? null : new Extension(action, 2);
        }
        if (!is<Copy>(op) && (!is<Borrow>(op) || !op.access.read())) return null;
        const result = is<Copy>(op) ? op.result : op.result;
        const kind = program.types.kind(code.body.rows.slots.at(result).type);
        if (!kind.numeric() && !kind.same(kindBoolean)) return null;
    }
    return null;
}

// Only the result allocation disappears. The original call still owns
// both position checks, its source location and its failure continuation.
function measured(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    const id = code.body.rows.operation(block, 0);
    const first: borrow<Operation> = code.body.rows.operations.at(id).operation;
    if (!is<Call>(first) || first.inputs.count !== 3) return null;
    const target = first.target;
    if (!is<BuiltInTarget>(target) || !target.operation.same(builtSlice)) return null;
    const text = first.result;
    if (text === null || !once(ending, code, text)) return null;
    const loan: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    if (!is<Borrow>(loan) || !loan.access.read() || !once(ending, code, loan.result)) return null;
    const source: borrow<Place> = code.body.rows.places.at(loan.place);
    const root = source.root;
    if (source.steps.count !== 0 || !is<Id<Slot>>(root) || !root.same(text)) return null;
    const count: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 2)).operation;
    if (!is<Call>(count) || !uses(code, count, builtByteCount, 0, loan.result)) return null;
    const result = count.result;
    if (result === null || !clear(ending, code, new Block(block.first + 1, 2), 2)) return null;
    const action = call(tree, ending, program, code, id);
    if (!is<Assign>(action)) return null;
    const original = tree.expressions.at(action.value);
    if (!is<Builtin>(original)) return null;
    const offsets = original.path === "tsonic_runtime::position::slice_offsets";
    if (!offsets && original.path !== "tsonic_runtime::position::slice") return null;
    const path = offsets ? "tsonic_runtime::position::offset_byte_count" : "tsonic_runtime::position::slice_byte_count";
    const size = new Builtin(path, original.inputs, original.propagate);
    const assign = new Assign(ending.frame.name(result), tree.expressions.add(size));
    const end = ending.write(tree, program, code, id, assign);
    return end === null ? null : new Extension(end, 3);
}

export function extension(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    if (block.count < 3) return null;
    const first: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 0)).operation;
    if (is<Call>(first)) return measured(tree, ending, program, code, block);
    if (is<ArrayBuild>(first)) return list(tree, ending, program, code, block);
    if (!is<Copy>(first) || first.written || !once(ending, code, first.result)) return null;
    if (is<Borrow>(code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation)) return lend(tree, ending, program, code, block);
    if (!program.types.kind(code.body.rows.slots.at(first.result).type).same(kindString)) return null;
    let i: uint32 = 1;
    while (i < block.count && is<Copy>(code.body.rows.operations.at(code.body.rows.operation(block, i)).operation)) i += 1;
    if (i + 1 >= block.count) return null;
    const op: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i)).operation;
    if (!is<Join>(op) || op.parts.count < 2 || !once(ending, code, op.result)) return null;
    const write: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i + 1)).operation;
    if (!is<Write>(write) || !same(code, write.place, first.place)) return null;
    const result = write.value;
    if (!is<Id<Slot>>(result) || !result.same(op.result)) return null;
    const left = code.body.rows.taken.at(code.body.rows.pool.at(op.parts, 0));
    if (!is<Id<Slot>>(left) || !left.same(first.result) || !clear(ending, code, block, i + 1)) return null;
    const prefix = copies(tree, ending, program, code, new Block(block.first + 1, i - 1));
    if (prefix === null) return null;
    const parts = new Run<Taken>(op.parts.first + 1, op.parts.count - 1);
    const right = code.body.rows.taken.at(code.body.rows.pool.at(parts, 0));
    const direct = parts.count === 1 && (is<Id<Slot>>(right)
        ? program.types.kind(code.body.rows.slots.at(right).type).same(kindString)
        : is<TextConstant>(program.rows.constants.at(right)));
    const rest = direct ? taken(tree, ending.frame, program, right) : suffix(tree, ending, program, code, new Join(op.result, parts));
    if (rest === null) return null;
    const target = place(tree, ending.frame, program, code, new Access(write.place, true, false));
    if (target === null) return null;
    // Keep the write's completion edge, including releases of suffix inputs.
    const id = code.body.rows.operation(block, i + 1);
    if (!code.reached(id) || ending.lists.of(code.facts.operations.at(id).previous) !== 0) return null;
    const action = apply(tree, "tsonic_runtime::words::extend", prefix, rest, target);
    const end = ending.write(tree, program, code, id, action);
    return end === null ? null : new Extension(end, i + 2);
}

function suffix(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, op: Join): Id<Expression> | null {
    const assignment = join(tree, ending.frame, program, code, op);
    return assignment === null ? null : assignment.value;
}

export function uses(code: Verified, call: Call, op: BuiltIn, index: uint32, slot: Id<Slot>): boolean {
    const target = call.target;
    if (!is<BuiltInTarget>(target) || !target.operation.same(op) || index >= call.inputs.count) return false;
    const input = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, index));
    return is<Id<Slot>>(input) && input.same(slot);
}

function receiver(code: Verified, loan: Borrow, list: Id<Slot>): boolean {
    const source: borrow<Place> = code.body.rows.places.at(loan.place);
    const root = source.root;
    return loan.access.mutable() && source.steps.count === 0 && is<Id<Slot>>(root) && root.same(list);
}

// An empty list receives the entire old slice, then one or more elements.
// Capture the whole suffix before modifying the original vector.
function list(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    if (block.count < 8) return null;
    const first: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 0)).operation;
    if (!is<ArrayBuild>(first) || first.elements.count !== 0 || !program.types.kind(first.type).same(kindList)) return null;
    if (!isTemporary(code.body.rows.slots.at(first.result))) return null;
    const read: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    const part: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 2)).operation;
    const loan: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 3)).operation;
    const spread: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 4)).operation;
    if (!is<Borrow>(read) || !is<Call>(part) || !is<Borrow>(loan) || !is<Call>(spread)) return null;
    if (!uses(code, part, builtPart, 0, read.result) || part.inputs.count !== 1) return null;
    const view = part.result;
    if (view === null || !once(ending, code, view) || !once(ending, code, read.result)) return null;
    if (!once(ending, code, loan.result) || !receiver(code, loan, first.result)) return null;
    if (!uses(code, spread, builtAppend, 0, loan.result) || !uses(code, spread, builtAppend, 2, view)) return null;
    let i: uint32 = 5;
    let prefix = new IdList<Statement>();
    let values = new IdList<Expression>();
    while (i < block.count) {
        const op: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i)).operation;
        if (is<Copy>(op)) {
            if (op.written || !once(ending, code, op.result)) return null;
            const action = transfer(tree, ending.frame, program, code, op);
            if (action === null) return null;
            prefix.append(tree.addStatement(action));
            i += 1;
            continue;
        }
        if (!is<Borrow>(op)) break;
        if (i + 1 >= block.count || !receiver(code, op, first.result) || !once(ending, code, op.result)) return null;
        const add: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i + 1)).operation;
        if (!is<Call>(add) || !uses(code, add, builtAdd, 0, op.result) || add.inputs.count !== 2) return null;
        const item = code.body.rows.taken.at(code.body.rows.pool.at(add.inputs, 1));
        const value = taken(tree, ending.frame, program, item);
        if (value === null) return null;
        values.append(value);
        i += 2;
    }
    if (i >= block.count || values.count() === 0 || ending.uses.at(first.result.position) !== values.count() + 2) return null;
    const write: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, i)).operation;
    if (!is<Write>(write) || !same(code, read.place, write.place)) return null;
    const result = write.value;
    if (!is<Id<Slot>>(result) || !result.same(first.result) || !clear(ending, code, block, i)) return null;
    const id = code.body.rows.operation(block, i);
    if (!code.reached(id) || ending.lists.of(code.facts.operations.at(id).previous) !== 0) return null;
    const target = place(tree, ending.frame, program, code, new Access(write.place, true, false));
    if (target === null) return null;
    const last = values.pop();
    const path = "tsonic_runtime::list::extend_one";
    for (let j: uint32 = 0; j < values.count(); j += 1) prefix.append(invoke(tree, path, values.at(j), target));
    const action = apply(tree, path, prefix, last, target);
    const end = ending.write(tree, program, code, id, action);
    return end === null ? null : new Extension(end, i + 1);
}
