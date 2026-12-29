import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { attrDeprecated } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { OutputModule } from "../selection/modules.js";
import type { Binding } from "../tree/binding.js";
import { NamedDeprecation } from "../tree/module.js";
import type { Tree } from "../tree/tree.js";
import type { Link } from "./frame/link.js";
import type { Source } from "./frame/source.js";

export function functionNote(tree: mut<Tree>, program: Program, id: InstanceId, binding: Id<Binding>): void {
    const row = program.attributes.find(program.instance(id).origin, attrDeprecated);
    if (row !== null) {
        tree.deprecate(binding, program.attributes.text(row));
    }
}

export function inputNote(tree: mut<Tree>, source: Source, position: uint32, binding: Id<Binding>): void {
    if (source.body >= source.layout.bodies.instances) {
        return;
    }
    const program: borrow<Program> = source.program;
    if (program.attributes.count() === 0) {
        return;
    }
    const origin = program.instance(new Id<InstanceKey>(source.body)).origin;
    const row = program.attributes.parameter(origin, position, attrDeprecated);
    if (row !== null) {
        tree.deprecate(binding, program.attributes.text(row));
    }
}

export function typeNotes(link: mut<Link>, program: Program, module: OutputModule): void {
    for (let index: uint32 = 0; index < module.notes.count(); index += 1) {
        const row = program.attributes.at(module.notes.at(index));
        link.item(new NamedDeprecation(row.label, program.attributes.text(row)));
    }
}
