import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { FunctionValue } from "@core/bodies/expressions";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { is, move, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Forward } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { ClosureSite } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../values/place.js";

export function closure(
    frame: mut<Frame>, source: Source, node: FunctionValue<Use>, captures: List<Stored>, forward: Forward | null,
): ExpressionId {
    const target = node.functionId;
    if (forward !== null) {
        const helper = frame.link.host(source.program, forward.number);
        return reference(frame.link.tree, helper);
    }
    if (is<Id<ClosureKey>>(target)) {
        const number = source.layout.selection.facts.bodies.closure(target);
        let environment = new IdList<Expression>();
        for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
            const item = rowAt(captures, i);
            environment.append(item.value);
            const key = item.key;
            if (key !== null) {
                environment.append(key);
            }
        }
        const id = frame.link.tree.reserveFunction();
        frame.link.requestClosure(new ClosureSite(number, id, frame.depth, move(environment)));
        return id;
    }
    const binding = is<Id<InstanceKey>>(target)
        ? frame.link.instance(source.program, target)
        : frame.link.external(source.program, target);
    return reference(frame.link.tree, binding);
}
