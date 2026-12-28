import { type BuiltIn, builtReplaceValue, builtShared, builtAtomic, builtMutex, builtLock, builtLoad, builtStore, builtCompareExchange,
    builtUpgrade, builtWeaken } from "@types/builtins/operations";

import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { atomicName } from "../../layout/shape.js";
import { concat } from "../../platform/format.js";
import { AtomicMethod, Builtin, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function atomicCall(tree: mut<Tree>, program: Program, target: BuiltInTarget, args: IdList<Expression>): Id<Expression> | null {
    const op = target.operation;
    if (op.same(builtAtomic)) {
        const name = atomicName(program.types.kind(program.types.argument(target.type, 0)));
        if (name === null) return null;
        const values = tree.expressions.run(args);
        return tree.expressions.add(new Builtin(concat(name, "::new"), values, false));
    }
    const method = op.same(builtLoad) ? "load" : op.same(builtStore) ? "store" : op.same(builtCompareExchange) ? "compare_exchange" : null;
    if (method === null) return null;
    const inputs = tree.expressions.run(args);
    return tree.expressions.add(new AtomicMethod(method, inputs));
}

export function sharedFunction(op: BuiltIn, releasing: boolean, fails: boolean): string | null {
    if (op.same(builtReplaceValue)) return "core::mem::replace";
    if (op.same(builtShared) && fails) return "tsonic_runtime::shared::new_try";
    if (op.same(builtShared)) return releasing ? "tsonic_runtime::shared::new_releasing" : "tsonic_runtime::shared::new";
    if (op.same(builtWeaken)) return "tsonic_runtime::shared::weaken";
    if (op.same(builtUpgrade)) return "tsonic_runtime::shared::upgrade";
    if (op.same(builtMutex)) return "tsonic_runtime::mutex::new";
    if (op.same(builtLock)) return "tsonic_runtime::mutex::lock";
    return null;
}
