import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { InputSlot, type Slot } from "@core/storage/slot";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { contentType } from "./types/typing.js";
import type { Layout } from "../layout/layout.js";
import { rootScope } from "@core/storage/marks";
import { zeros } from "@base/identity/uint32-vector";
import { Releases } from "@program/targets/releases";
import { manualSlots } from "./slots/space.js";
import { Outline } from "@program/rows/outline";
import { Exits } from "@program/targets/exits";
import { Ending } from "./releases/ending.js";
import { constructed } from "../selection/constructors.js";
import { functionName } from "../selection/names.js";
import { Binding } from "../tree/binding.js";
import { Routine } from "../tree/routine.js";
import { Declare, Storage, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Parameter } from "../tree/type.js";
import { Writer } from "./body.js";
import { Frame } from "./frame/frame.js";

export function routine(tree: mut<Tree>, program: Program, id: InstanceId, layout: Layout): Refusal | null {
    const instance = program.rows.instances.at(id);
    const place = siteOf(program, instance.origin);
    if (instance.form.waits || instance.form.yields) return unsupported("RUST", "suspending body", place);
    const result = contentType(tree, program, instance.signature.result, instance.signature.content, false);
    if (result === null || !instance.signature.content.owned()) return unsupported("RUST", "result representation", place);
    const body: borrow<Body> = instance.code.body;
    const frame = new Frame(tree.bindings.count(), constructed(body));
    if (frame.object !== null && instance.code.facts.fails) return unsupported("RUST", "failure during construction", place);
    const kept = zeros(instance.code.facts.releases.count());
    const lists = new Releases(instance.code, layout.releasing, kept);
    const manual = manualSlots(instance.code, lists);
    let statements = new IdList<Statement>();
    let inputs = new IdList<Parameter>();
    for (let i: uint32 = 0; i < body.rows.slots.count(); i += 1) {
        const slot = body.rows.slots.at(new Id<Slot>(i));
        const type = contentType(tree, program, slot.type, slot.content, false);
        if (type === null) return unsupported("RUST", "slot representation", place);
        const special = manual.at(i) !== 0;
        const binding = tree.bindings.add(new Binding(null, special));
        if (frame.building(new Id<Slot>(i))) continue;
        const variable = new Parameter(binding, type);
        if (special) statements.append(tree.addStatement(new Storage(variable, is<InputSlot>(slot.role))));
        else if (!is<InputSlot>(slot.role)) statements.append(tree.addStatement(new Declare(variable)));
    }
    for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
        const slot = body.rows.pool.at(body.inputs, i);
        const input = body.rows.slots.at(slot);
        const type = contentType(tree, program, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "input representation", place);
        inputs.append(tree.parameters.add(new Parameter(frame.name(slot), type)));
    }
    const exits = new Exits(instance.code, program.types, layout.releasing, lists, new Outline(body));
    const ending = new Ending(tree, instance.code, frame, move(lists), move(exits));
    const writer = new Writer(frame, move(ending));
    writer.ending.flags.declare(tree, instance.code, rootScope(), statements);
    const refused = writer.write(tree, program, instance.code, body.root, statements);
    if (refused !== null) return refused;
    const parameters = tree.parameters.run(inputs);
    const block = tree.block(statements);
    tree.items.add(new Routine(functionName(id), parameters, result, block, instance.code.facts.fails));
    return null;
}
