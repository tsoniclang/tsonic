// Part 5 §5. Only selection can authorize an independent root.
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Refusal } from "@program/targets/refusal";
import { optionalPayload } from "@program/types/type-contents";
import type { Layout } from "../../layout/layout.js";
import { armTag } from "../../layout/union.js";
import { Transport } from "../../tree/binding.js";
import { RootCalls, RootRights, type Tree } from "../../tree/tree.js";
import { internal } from "../diagnostic.js";

export function selectFrame(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
    executor: string,
): Refusal | null {
    const driver = selected.facts.driver;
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
    const body = selected.facts.bodies.instance(id);
    const cancel = program.types.argument(result, stop);
    let parameter = "";
    if (selected.facts.needsExecutor(body) || selected.facts.needsExecutorValue(cancel)) {
        if (executor.isEmpty()) {
            return internal("pending frame executor", null);
        }
        parameter = executor;
    }
    tree.hosts.set(poll.position, new Transport(callback, callback, 0, `global::System.Func<${carrier.keyword}>`));
    tree.hosts.set(end.position, new Transport(action, action, 0, "global::System.Action"));
    let root = new RootCalls(
        body,
        parameter,
        carrier,
        armTag(program, layout.shapes.table.generics, answer, flag),
        new RootRights(rights, stop, cancel.position, wake, program.types.argument(result, wake).position),
    );
    root.poll = poll.position;
    root.end = end.position;
    const report = driver.report;
    if (report !== null) {
        root.report = selected.facts.bodies.instance(report);
    }
    tree.root = move(root);
    return null;
}
