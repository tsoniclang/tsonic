import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import type { uint32, mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    builtClear,
    builtCount,
    builtExclude,
    builtFound,
    builtGet,
    builtInclude,
    builtMap,
    builtPut,
    builtReplace,
    builtReserve,
    builtSet,
    builtTake,
} from "@types/builtins/operations";
import { hasEntries } from "@types/domains/domains";
import { Address, Builtin, type Expression, TextValue } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function mapFunction(program: Program, target: BuiltInTarget, policy: uint32): string | null {
    const op = target.operation;
    if (op.same(builtFound)) {
        return "tsonic_runtime::map::found";
    }
    if (op.same(builtMap) || op.same(builtSet)) {
        return "tsonic_runtime::map::new";
    }
    if (!hasEntries(program.types.kind(target.type))) {
        return null;
    }
    if (op.same(builtCount)) {
        return "tsonic_runtime::map::length";
    }
    if (op.same(builtReserve)) {
        return "tsonic_runtime::map::reserve";
    }
    if (policy === 2 && op.same(builtClear)) {
        return "tsonic_runtime::map::clear_try";
    }
    if (policy !== 0 && op.same(builtClear)) {
        return "tsonic_runtime::map::clear_releasing";
    }
    if (policy === 2 && op.same(builtPut)) {
        return "tsonic_runtime::map::put_try";
    }
    if (policy !== 0 && op.same(builtPut)) {
        return "tsonic_runtime::map::put_releasing";
    }
    if (op.same(builtClear)) {
        return "tsonic_runtime::map::clear";
    }
    if (op.same(builtInclude)) {
        return "tsonic_runtime::map::include";
    }
    if (op.same(builtExclude)) {
        return "tsonic_runtime::map::exclude";
    }
    if (op.same(builtPut)) {
        return "tsonic_runtime::map::put";
    }
    if (op.same(builtReplace)) {
        return "tsonic_runtime::map::replace";
    }
    if (op.same(builtGet)) {
        return "tsonic_runtime::map::get";
    }
    if (op.same(builtTake)) {
        return "tsonic_runtime::map::take";
    }
    return null;
}

export function find(
    tree: mut<Tree>,
    map: Id<Expression>,
    key: Id<Expression>,
    presence: boolean,
    site: string | null,
): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(map, false, true)));
    args.append(tree.expressions.add(new Address(key, false, true)));
    if (site !== null) {
        args.append(tree.expressions.add(new TextValue(site, false)));
    }
    const path =
        site !== null
            ? "tsonic_runtime::map::require"
            : presence
              ? "tsonic_runtime::map::contains_key"
              : "tsonic_runtime::map::find";
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(path, run, site !== null));
}

export function readEntry(tree: mut<Tree>, map: Id<Expression>, index: Id<Expression>, key: boolean): Id<Expression> {
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Address(map, false, true)));
    args.append(index);
    const name = key ? "tsonic_runtime::map::key" : "tsonic_runtime::map::value";
    const run = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(name, run, false));
}
