import type { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { kindArray, kindList } from "@types/domains/domains";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Bound, through } from "@core/operations/compute";
import { Split } from "@core/operations/split";
import type { OperationId } from "@core/operations/operation";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    Method,
    VerifiedAccess,
    Address,
    Load,
    Variable,
    Builtin,
    type Expression,
    TextValue,
} from "../../tree/expression.js";
import { Evaluate, Pair } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { placeText } from "../frame/link.js";
import { operand } from "../slots/operand.js";

// A native input may exceed the language width. Test its length once
// at the observation, before the u32 value enters the checked body.
export function countOf(tree: mut<Tree>, value: Id<Expression>): Id<Expression> {
    let count = new IdList<Expression>();
    count.append(value);
    const values = tree.expressions.run(count);
    return tree.expressions.add(new Builtin("tsonic_runtime::list::count", values, false));
}

export function bound(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    id: OperationId,
): Evaluate | null {
    const operation = code.body.row(id);
    const row = operation.operation;
    if (!is<Bound>(row)) {
        return null;
    }
    const index = operand(tree, frame, program, code, row.index);
    if (index === null) {
        return null;
    }
    const length = operand(tree, frame, program, code, row.length);
    if (length === null) {
        return null;
    }
    let args = new IdList<Expression>();
    args.append(index);
    args.append(length);
    args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
    const run = tree.expressions.run(args);
    const check = row.comparison.same(through) ? "tsonic_runtime::slice::split_check" : "tsonic_runtime::slice::check";
    return new Evaluate(tree.expressions.add(new Builtin(check, run, true)));
}

export function split(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Pair | null {
    const operation = code.body.row(id);
    const row = operation.operation;
    if (!is<Split>(row)) {
        return null;
    }
    const at = operand(tree, frame, program, code, row.at);
    if (at === null) {
        return null;
    }
    const source = code.body.slot(row.source);
    const change = source.content.mutable();
    const variable = tree.expressions.add(new Variable(frame.name(row.source)));

    let args = new IdList<Expression>();
    args.append(sliceBase(tree, program, source, variable));
    args.append(at);
    if (row.fails) {
        args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
    }
    const checked = change ? "tsonic_runtime::slice::split_mut" : "tsonic_runtime::slice::split";
    const plain = change ? "tsonic_runtime::slice::halves_mut" : "tsonic_runtime::slice::halves";
    const run = tree.expressions.run(args);
    const call = tree.expressions.add(new Builtin(row.fails ? checked : plain, run, row.fails));
    return new Pair(frame.name(row.first), frame.name(row.second), call);
}

export function sliceBase(tree: mut<Tree>, program: Program, source: Slot, variable: Id<Expression>): Id<Expression> {
    if (source.content.read() && program.types.kind(source.type).same(kindList) && tree.isReference(variable)) {
        return tree.expressions.add(new Method(variable, "as_slice"));
    }
    const whole = tree.expressions.add(new Load(variable, false));
    const address = tree.expressions.add(new Address(whole, source.content.mutable(), false));
    const kind = program.types.kind(source.type);
    const extent = kind.same(kindArray) ? program.types.size(program.types.extent(source.type)) : null;
    const empty = extent !== null && extent === 0;
    if (!empty && !kind.same(kindList)) {
        return address;
    }
    let inputs = new IdList<Expression>();
    inputs.append(address);
    const run = tree.expressions.run(inputs);
    const name = empty
        ? source.content.mutable()
            ? "tsonic_runtime::slice::empty_mut"
            : "tsonic_runtime::slice::empty"
        : source.content.mutable()
          ? "tsonic_runtime::slice::list_mut"
          : "tsonic_runtime::slice::list";
    const slice = tree.expressions.add(new Builtin(name, run, false));
    return empty ? slice : tree.expressions.add(new VerifiedAccess(slice));
}
