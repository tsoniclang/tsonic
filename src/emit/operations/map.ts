import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { BuiltInTarget } from "@core/operations/call";
import { Find } from "@core/operations/compute";
import type { OperationRow, OperationId } from "@core/operations/operation";
import { type borrow, is, type uint32, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { builtClear, builtCount, builtExclude, builtFirst, builtFollowing, builtFound, builtGet, builtInclude,
    builtMap, builtPut, builtReplace, builtReserve, builtSet, builtTake } from "@types/builtins/operations";
import { hasEntries } from "@types/domains/domains";
import { Address, Builtin, type Expression, TextValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { placeText } from "../frame/link.js";
import { operand } from "../slots/operand.js";
import { Access, place } from "../values/place.js";

export function mapFunction(program: Program, target: BuiltInTarget, policy: uint32): string | null {
    const op = target.operation;
    if (op.same(builtFound)) return "tsonic_runtime::map::found";
    if (op.same(builtMap) || op.same(builtSet)) return "tsonic_runtime::map::new";
    if (!hasEntries(program.types.kind(target.type))) return null;
    if (op.same(builtCount)) return "tsonic_runtime::map::length";
    if (op.same(builtReserve)) return "tsonic_runtime::map::reserve";
    if (policy === 2 && op.same(builtClear)) return "tsonic_runtime::map::clear_try";
    if (policy !== 0 && op.same(builtClear)) return "tsonic_runtime::map::clear_releasing";
    if (policy === 2 && op.same(builtPut)) return "tsonic_runtime::map::put_try";
    if (policy !== 0 && op.same(builtPut)) return "tsonic_runtime::map::put_releasing";
    if (op.same(builtClear)) return "tsonic_runtime::map::clear";
    if (op.same(builtFirst)) return "tsonic_runtime::map::first";
    if (op.same(builtFollowing)) return "tsonic_runtime::map::following";
    if (op.same(builtInclude)) return "tsonic_runtime::map::include";
    if (op.same(builtExclude)) return "tsonic_runtime::map::exclude";
    if (op.same(builtPut)) return "tsonic_runtime::map::put";
    if (op.same(builtReplace)) return "tsonic_runtime::map::replace";
    if (op.same(builtGet)) return "tsonic_runtime::map::get";
    if (op.same(builtTake)) return "tsonic_runtime::map::take";
    return null;
}

export function find(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Assign | null {
    const operation: borrow<OperationRow> = code.body.rows.operations.at(id);
    const row = operation.operation;
    if (!is<Find>(row)) return null;
    const map = place(tree, frame, program, code, new Access(row.map, false, false));
    if (map === null) return null;
    const key = operand(tree, frame, program, code, row.key);
    if (key === null) return null;
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(map, false, true)));
    args.append(tree.expressions.add(new Address(key, false, true)));
    if (row.fails) args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
    const path = row.fails ? "tsonic_runtime::map::require" : "tsonic_runtime::map::find";
    const run = tree.expressions.run(args);
    return new Assign(frame.name(row.result), tree.expressions.add(new Builtin(path, run, row.fails)));
}
