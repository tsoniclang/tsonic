// Part 5 §5. Only selection can authorize an independent root.
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { Refusal } from "@program/targets/refusal";
import { optionalPayload } from "@program/types/type-contents";
import type { Layout } from "../../layout/layout.js";
import { armTag } from "../../layout/union.js";
import { Transport } from "../../tree/binding.js";
import { RootCalls, type Tree } from "../../tree/tree.js";
import { internal } from "../diagnostic.js";

export function selectFrame(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    const driver = selected.driver;
    const id = driver.frame;
    if (id === null) {
        return null;
    }
    const instance = program.instance(id);
    const signature = instance.signature;
    const result = signature.result;
    const stop = program.types.fieldPosition(result, "stop");
    const wake = program.types.fieldPosition(result, "wake");
    const poll = program.input(program.at(signature.inputs, 0)).type;
    const end = program.input(program.at(signature.inputs, 1)).type;
    const answer = program.types.resultType(poll);
    const flag = optionalPayload(program, answer);
    const carrier = layout.select(program, answer);
    const rights = layout.select(program, result);
    const callback = layout.select(program, poll);
    const action = layout.select(program, end);
    if (
        stop === null ||
        wake === null ||
        flag === null ||
        carrier === null ||
        rights === null ||
        callback === null ||
        action === null
    ) {
        return internal("pending frame layout", null);
    }
    const body = selected.bodies.instance(id);
    const executor = driver.executor;
    let parameter = "";
    if (selected.needsExecutor(body)) {
        const type = executor === null ? null : layout.select(program, executor);
        if (type === null) {
            return internal("pending frame executor", null);
        }
        parameter = type.keyword;
    }
    tree.hosts.set(poll.position, new Transport(callback, callback, 0, `global::System.Func<${carrier.keyword}>`));
    tree.hosts.set(end.position, new Transport(action, action, 0, "global::System.Action"));
    tree.root = new RootCalls(
        body,
        parameter,
        carrier,
        armTag(program, flag),
        rights.keyword,
        stop,
        program.types.argument(result, stop).position,
        wake,
        program.types.argument(result, wake).position,
    );
    return null;
}
