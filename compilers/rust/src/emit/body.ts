import { is, move } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { Id } from "@base/identity/id";
import { type InstanceKey } from "@core/storage/key";
import { attrCname, attrInline } from "@program/rows/attributes";
import { siteOf } from "@program/rows/program";
import { SequenceBody, AsyncSequence, Task } from "@program/targets/control/bodies";
import { Effects, Convention } from "../tree/routine.js";
import { Binding, Member } from "../tree/binding.js";
import { Hold } from "../tree/statement.js";
import { Field } from "../tree/expression.js";
import { localField } from "../layout/class.js";
import { selectedBody } from "./frame/source.js";
import { homes, retained } from "./frame/bindings.js";
import { Frame } from "./frame/frame.js";
import { marks, compatible } from "./attributes.js";
import { writeStatement } from "./statements/statement.js";
import { projectCleanup } from "./cleanup/entries.js";
import { closeUnopened } from "./suspension/close.js";
import { sealRoutine, needsFrame } from "./routine.js";

import type { mut, uint32 } from "@platform/core";
import type { Domain } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import { Refusal } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

export function writeBody(link: mut<Link>, selection: Selection, number: uint32, domain: Domain): Routine | Refusal {
    const body = selectedBody(selection, number, domain);
    const id = body.id;
    const signature = body.signature;
    const waits = is<Task | AsyncSequence>(body.form);
    const yields = is<SequenceBody | AsyncSequence>(body.form);
    const pinned = needsFrame(body);
    const origin = is<Id<InstanceKey>>(id) ? link.program.instance(id).origin : link.program.closure(id).origin;
    const symbol = link.program.attributes.find(origin, attrCname);
    if (
        is<Id<InstanceKey>>(id) &&
        symbol !== null &&
        (waits || yields || signature.fails || !compatible(link.program, link.program.instance(id).signature))
    ) {
        return new Refusal(
            "RUST_ATTRIBUTE",
            "Rust cname requires a synchronous, infallible C-compatible signature",
            siteOf(link.program, symbol.site),
        );
    }
    const attributes = marks(link.tree, link.program, link.layout, origin, null);
    const inline =
        signature.receiver !== null &&
        !pinned &&
        body.cost <= 64 &&
        link.program.attributes.find(origin, attrInline) === null;
    let storage = homes(link, body);
    const selected = retained(body, storage);
    let cleanup = projectCleanup(body, selected);
    let frame = new Frame(link, body, move(storage), move(cleanup));
    if (rowCount(signature.captures) > 0) {
        const environment = frame.link.tree.bindings.add(new Binding(null, "environment", false, null));
        frame.environment = environment;
        const value = frame.link.tree.read(environment);
        for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
            const field = frame.expression(new Field(value, localField(i)));
            frame.statement(new Hold(frame.name(rowAt(signature.captures, i)), field));
        }
    }
    const initial = body.initial;
    if (initial !== null) closeUnopened(frame, initial);
    writeStatement(frame, body.root);
    const block = frame.end();
    const effects = new Effects(signature.fails, new Convention(waits, yields, false, false), attributes, inline);
    return sealRoutine(frame, block, effects);
}
