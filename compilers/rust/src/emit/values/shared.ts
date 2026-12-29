import {
    type BuiltIn,
    builtShared,
    builtAtomic,
    builtMutex,
    builtLock,
    builtLoad,
    builtStore,
    builtCompareExchange,
    builtAtomicExchange,
    builtFetchAdd,
    builtUpgrade,
    builtWeaken,
} from "@types/builtins/operations";

import { type MemoryOrder, relaxed, acquire, release, acquireRelease, sequential } from "@types/builtins/orders";
import { pointerClass } from "../../layout/class.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { BuiltInTarget } from "@core/operations/call";
import { Error, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { atomicName } from "../../layout/shape.js";
import { concat } from "../../platform/format.js";
import { Method, AtomicMethod, Builtin, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function order(value: MemoryOrder): string {
    if (value.same(relaxed)) {
        return "Relaxed";
    }
    if (value.same(acquire)) {
        return "Acquire";
    }
    if (value.same(release)) {
        return "Release";
    }
    if (value.same(acquireRelease)) {
        return "AcqRel";
    }
    if (value.same(sequential)) {
        return "SeqCst";
    }
    throw new Error("Invalid checked memory order");
}

function atomicMethod(op: BuiltIn): string | null {
    if (op.same(builtLoad)) {
        return "load";
    }
    if (op.same(builtStore)) {
        return "store";
    }
    if (op.same(builtAtomicExchange)) {
        return "swap";
    }
    if (op.same(builtCompareExchange)) {
        return "compare_exchange";
    }
    return op.same(builtFetchAdd) ? "fetch_add" : null;
}

export function atomicCall(
    tree: mut<Tree>,
    program: Program,
    target: BuiltInTarget,
    args: IdList<Expression>,
): Id<Expression> | null {
    const op = target.operation;
    if (op.same(builtAtomic)) {
        const payload = program.types.argument(target.type, 0);
        if (pointerClass(program, payload)) {
            const raw = tree.expressions.add(new Method(args.at(0), "as_ptr"));
            let values = new IdList<Expression>();
            values.append(raw);
            const inputs = tree.expressions.run(values);
            return tree.expressions.add(new Builtin("std::sync::atomic::AtomicPtr::new", inputs, false));
        }
        const name = atomicName(program.types.kind(payload));
        if (name === null) {
            return null;
        }
        const values = tree.expressions.run(args);
        return tree.expressions.add(new Builtin(concat(name, "::new"), values, false));
    }
    const method = atomicMethod(op);
    if (method === null) {
        return null;
    }
    const orders = target.orders;
    if (orders === null) {
        throw new Error("Missing checked atomic orders");
    }
    const failure = orders.failure;
    const pointer = pointerClass(program, program.types.argument(target.type, 0));
    const inputs = tree.expressions.run(args);
    const second = failure === null ? null : order(failure);
    return tree.expressions.add(new AtomicMethod(method, inputs, order(orders.success), second, pointer));
}

export function sharedFunction(op: BuiltIn, releasing: boolean, fails: boolean): string | null {
    if (op.same(builtShared) && fails) {
        return "tsonic_runtime::shared::new_try";
    }
    if (op.same(builtShared)) {
        return releasing ? "tsonic_runtime::shared::new_releasing" : "tsonic_runtime::shared::new";
    }
    if (op.same(builtWeaken)) {
        return "tsonic_runtime::shared::weaken";
    }
    if (op.same(builtUpgrade)) {
        return "tsonic_runtime::shared::upgrade";
    }
    if (op.same(builtMutex)) {
        return "tsonic_runtime::mutex::new";
    }
    if (op.same(builtLock)) {
        return "tsonic_runtime::mutex::lock";
    }
    return null;
}
