import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Origin } from "@core/storage/origin";
import type { CallSignature } from "@core/storage/signature";
import type { BodyId, InstanceKey } from "@core/storage/key";
import { InputSlot, type Slot } from "@core/storage/slot";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { Forms, contentType } from "./types/typing.js";
import type { Layout } from "../layout/layout.js";
import { rootScope } from "@core/storage/marks";
import { manualSlots } from "./slots/space.js";
import { Ending } from "./releases/ending.js";
import { constructed } from "../selection/constructors.js";
import { closureName, functionName } from "../selection/names.js";
import { Binding } from "../tree/binding.js";
import { Routine } from "../tree/routine.js";
import { Declare, Storage, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Parameter } from "../tree/type.js";
import { Writer } from "./body.js";
import { Frame } from "./frame/frame.js";

class Source {
    readonly name: string;
    readonly signature: CallSignature;
    readonly origin: Origin;
    readonly code: borrow<Verified, code>;

    constructor(name: string, signature: CallSignature, origin: Origin, code: Verified) {
        this.name = name;
        this.signature = signature;
        this.origin = origin;
        this.code = code;
    }
}

export function routine(tree: mut<Tree>, program: Program, id: BodyId, layout: Layout): Refusal | null {
    if (is<Id<InstanceKey>>(id)) {
        const row = program.rows.instances.at(id);
        if (row.form.waits || row.form.yields) return unsupported("RUST", "suspending body", siteOf(program, row.origin));
        const source = new Source(functionName(id), row.signature, row.origin, row.code);
        return write(tree, program, source, layout);
    }
    const row = program.rows.closures.at(id);
    if (row.form.waits || row.form.yields || row.code.body.captures.count !== 0) {
        return unsupported("RUST", "suspending or capturing arrow", siteOf(program, row.origin));
    }
    const source = new Source(closureName(id), row.signature, row.origin, row.code);
    return write(tree, program, source, layout);
}

function write(tree: mut<Tree>, program: Program, instance: Source, layout: Layout): Refusal | null {
    const place = siteOf(program, instance.origin);
    const forms = new Forms(program, layout);
    const result = contentType(tree, forms, instance.signature.result, instance.signature.content, false);
    if (result === null) return unsupported("RUST", "result representation", place);
    const body: borrow<Body> = instance.code.body;
    const frame = new Frame(tree.bindings.count(), constructed(body));
    const manual = manualSlots(instance.code, layout.releasing);
    let statements = new IdList<Statement>();
    let inputs = new IdList<Parameter>();
    for (let i: uint32 = 0; i < body.rows.slots.count(); i += 1) {
        const slot = body.rows.slots.at(new Id<Slot>(i));
        const type = contentType(tree, forms, slot.type, slot.content, false);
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
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "input representation", place);
        inputs.append(tree.parameters.add(new Parameter(frame.name(slot), type)));
    }
    const ending = new Ending(tree, instance.code, frame, program, layout);
    const writer = new Writer(frame, move(ending));
    writer.ending.flags.declare(tree, instance.code, rootScope(), statements);
    const refused = writer.write(tree, program, instance.code, body.root, statements);
    if (refused !== null) return refused;
    const parameters = tree.parameters.run(inputs);
    const block = tree.block(statements);
    tree.items.add(new Routine(instance.name, parameters, result, block, instance.code.facts.fails));
    return null;
}
