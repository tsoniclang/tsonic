import type { Operation } from "@core/operations/operation";
import { wholeSlot } from "@core/bodies/fillers";
import { kindString } from "@types/domains/domains";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Arithmetic, Test } from "@core/operations/compute";
import { Choose } from "@core/operations/control";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import type { Constant } from "@core/storage/constant";
import { ArmStep, TargetStep, type Place, type PlaceId } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { opAdd } from "@syntax/tokens/operators";
import { builtGet, builtPut } from "@types/builtins/operations";
import { modeWrapping } from "@types/domains/operators";
import { Address, Builtin, type Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { Access, place } from "../values/place.js";
import { clear, Extension, once, uses } from "./append.js";
import { taken } from "./operand.js";

function sameKey(code: Verified, a: PlaceId, b: PlaceId): boolean {
    const x: borrow<Place> = code.body.rows.places.at(a);
    const y: borrow<Place> = code.body.rows.places.at(b);
    const l = x.root;
    const r = y.root;
    if (!is<Id<Slot>>(l) || !is<Id<Slot>>(r) || !l.same(r) || x.steps.count !== y.steps.count) return false;
    return x.steps.count === 0 || (x.steps.count === 1 &&
        is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(x.steps, 0))) &&
        is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(y.steps, 0))));
}

function fallback(ending: Ending, code: Verified, branch: Choose, old: Id<Slot>, sum: Arithmetic): Id<Constant> | null {
    if (branch.yes.count !== 2 || branch.no.count !== 1) return null;
    if (!clear(ending, code, branch.yes, 2) || !clear(ending, code, branch.no, 1)) return null;
    const extract: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(branch.yes, 0)).operation;
    const hit: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(branch.yes, 1)).operation;
    const miss: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(branch.no, 0)).operation;
    if (!is<Move>(extract) || !is<Write>(hit) || !is<Write>(miss)) return null;
    const arm: borrow<Place> = code.body.rows.places.at(extract.place);
    const root = arm.root;
    if (!is<Id<Slot>>(root) || !root.same(old) || arm.steps.count !== 1) return null;
    if (!is<ArmStep>(code.body.rows.steps.at(code.body.rows.pool.at(arm.steps, 0)))) return null;
    const value = hit.value;
    const key = sum.left;
    const other = miss.value;
    if (!is<Id<Slot>>(value) || !value.same(extract.result) || !once(ending, code, value)) return null;
    if (!is<Id<Place>>(key) || !is<Id<Constant>>(other)) return null;
    const a = wholeSlot(code.body.rows, hit.place);
    const b = wholeSlot(code.body.rows, miss.place);
    const c = wholeSlot(code.body.rows, key);
    if (a === null || b === null || c === null || !a.same(b) || !a.same(c) || !once(ending, code, a)) return null;
    return other;
}

export function update(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, block: Block): Extension | null {
    if (block.count < 9) return null;
    const sum: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 7)).operation;
    if (!is<Arithmetic>(sum) || sum.fails || !sum.operator.same(opAdd) || !sum.policy.same(modeWrapping)) return null;
    const delta = sum.right;
    if (!is<Id<Constant>>(delta)) return null;
    const dst: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 0)).operation;
    const key: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 1)).operation;
    const src: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 2)).operation;
    const read: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 3)).operation;
    if (!is<Borrow>(dst) || !dst.access.mutable() || !is<Copy>(key) || key.written || !is<Borrow>(src) || !src.access.read()) return null;
    if (!is<Copy>(read) && !is<Borrow>(read)) return null;
    if (is<Copy>(read) ? read.written : !read.access.read()) return null;
    const kind = program.types.kind(code.body.rows.slots.at(key.result).type);
    if (!kind.same(kindString) && !kind.numeric()) return null;
    const map = wholeSlot(code.body.rows, dst.place);
    const source = wholeSlot(code.body.rows, src.place);
    if (map === null || source === null || !source.same(map)) return null;
    if (!sameKey(code, key.place, is<Copy>(read) ? read.place : read.place)) return null;
    const get: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 4)).operation;
    const test: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 5)).operation;
    const branch: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 6)).operation;
    const put: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(block, 8)).operation;
    if (!is<Call>(get) || !is<Test>(test) || !is<Choose>(branch) || !is<Call>(put)) return null;
    const arg = is<Copy>(read) ? read.result : read.result;
    if (get.inputs.count !== 2 || !uses(code, get, builtGet, 0, src.result) || !uses(code, get, builtGet, 1, arg)) return null;
    if (put.inputs.count !== 3 || put.result !== null || !uses(code, put, builtPut, 0, dst.result)) return null;
    if (!uses(code, put, builtPut, 1, key.result) || !uses(code, put, builtPut, 2, sum.result)) return null;
    const old = get.result;
    const checked = wholeSlot(code.body.rows, test.place);
    const condition = branch.test;
    if (old === null || checked === null || !old.same(checked) || !is<Id<Place>>(condition)) return null;
    const flag = wholeSlot(code.body.rows, condition);
    if (flag === null || !flag.same(test.result) || test.shape !== null || test.arms.count !== 1) return null;
    if (!code.body.rows.pool.at(test.arms, 0).same(code.body.rows.slots.at(sum.result).type)) return null;
    if (!once(ending, code, dst.result) || !once(ending, code, key.result) || !once(ending, code, src.result)) return null;
    if (!once(ending, code, arg) || !once(ending, code, flag) || !once(ending, code, sum.result)) return null;
    if (ending.uses.at(old.position) !== 2 || !clear(ending, code, block, 8)) return null;
    const missing = fallback(ending, code, branch, old, sum);
    if (missing === null) return null;
    const receiver = place(tree, ending.frame, program, code, new Access(dst.place, true, false));
    const input = place(tree, ending.frame, program, code, new Access(key.place, false, false));
    const first = taken(tree, ending.frame, program, missing);
    const last = taken(tree, ending.frame, program, delta);
    if (receiver === null || input === null || first === null || last === null) return null;
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(receiver, true, true)));
    args.append(tree.expressions.add(new Address(input, false, true)));
    args.append(first);
    args.append(last);
    const inputs = tree.expressions.run(args);
    const action = new Evaluate(tree.expressions.add(new Builtin("tsonic_runtime::map::add_copy", inputs, false)));
    const end = ending.write(tree, program, code, code.body.rows.operation(block, 8), action);
    return end === null ? null : new Extension(end, 9);
}
