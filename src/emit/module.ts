import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey, ModuleConstantId } from "@core/storage/key";
import type { Verified } from "@core/bodies/verified";
import type { Origin } from "@core/storage/origin";
import { type List, rowAt, rowCount } from "@platform/list";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { textOfInstance, textOfType } from "@program/types/type-text";
import { type borrow, type Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { RuntimeFiles } from "../runtime/files.js";
import { codeAttribute, codeInternal, codeLimit, InternalError } from "../selection/diagnostic.js";
import { constantName, type ExportLink, type Links } from "../selection/links.js";
import type { OutputModule } from "../selection/modules.js";
import { ConstantItem, Export, FunctionItem, Reexport } from "../tree/module.js";
import { Tree } from "../tree/tree.js";
import { functionNote, typeNotes } from "./attributes.js";
import { writeBody } from "./body.js";
import { newConstant } from "./values/constant.js";
import { tooDeep } from "./control/depth.js";
import { Frame } from "./frame/frame.js";
import { writeHelpers } from "./adapters/helper.js";
import { Link } from "./frame/link.js";
import { Plan } from "./slots/plan.js";
import { Source } from "./frame/source.js";

export function checkAttributes(program: Program): Refusal | null {
    for (let index: uint32 = 0; index < program.attributes.count(); index += 1) {
        const row = program.attributes.at(index);
        if (!row.library && (row.core === null || !row.core.same(attrCname))) continue;
        const message = concat("JavaScript does not support attribute ", row.marker);
        return new Refusal(codeAttribute, message, siteOf(program, row.site));
    }
    return null;
}

function limited(program: Program, layout: Layout, module: OutputModule): Refusal | null {
    for (let position: uint32 = 0; position < module.members.functions.count(); position += 1) {
        const origin = tooDeep(program, layout.bodies, module.members.functions.at(position));
        if (origin !== null) return new Refusal(codeLimit, "Statements are nested too deep", siteOf(program, origin));
    }
    return null;
}

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    const code: borrow<Verified> = program.rows.instances.at(id).code;
    link.begin(program, program.rows.instances.at(id).origin);
    const source = new Source(program, layout, code, layout.bodies.instance(id), program.rows.instances.at(id).form);
    const plan = new Plan(source);
    let frame = new Frame(link, code.body.rows.slots.count());
    const written = writeBody(frame, source, plan);
    const binding = link.instance(program, id);
    functionNote(link.tree, program, id, binding);
    link.item(new FunctionItem(binding, written.form, written.routine));
}

function writeGlobal(link: mut<Link>, program: Program, layout: Layout, id: ModuleConstantId): void {
    const row = program.rows.moduleConstants.at(id);
    link.begin(program, row.origin);
    const value = newConstant(link, program, layout, row.value);
    const binding = link.constantBinding(program, id);
    link.item(new ConstantItem(binding, value));
}

// A function of another module is exported again.
function writeExport(link: mut<Link>, program: Program, module: OutputModule, row: ExportLink): void {
    const target = row.target;
    if (!is<Id<InstanceKey>>(target)) {
        const constant = link.constantBinding(program, target);
        link.item(new Export(constant, row.name));
        return;
    }
    const other = link.links.instance(module.module, target);
    if (other !== null) {
        link.item(new Reexport(other.specifier, other.name, row.name));
        return;
    }
    const binding = link.instance(program, target);
    link.item(new Export(binding, row.name));
}

// Everything that the module contains. The order is that of the items.
function writeAll(link: mut<Link>, program: Program, layout: Layout, module: OutputModule, exports: List<ExportLink>): void {
    for (let position: uint32 = 0; position < module.members.functions.count(); position += 1) {
        writeFunction(link, program, layout, module.members.functions.at(position));
    }
    for (let position: uint32 = 0; position < module.members.constants.count(); position += 1) {
        writeGlobal(link, program, layout, module.members.constants.at(position));
    }
    for (let position: uint32 = 0; position < rowCount(exports); position += 1) writeExport(link, program, module, rowAt(exports, position));
    writeHelpers(link, program, layout);
    typeNotes(link, program, module);
}

// The name of the function or the constant with this origin.
function nameAt(program: Program, module: OutputModule, origin: Origin): string {
    for (let position: uint32 = 0; position < module.members.functions.count(); position += 1) {
        const id = module.members.functions.at(position);
        if (program.rows.instances.at(id).origin.node.same(origin.node)) return textOfInstance(program, id);
    }
    for (let position: uint32 = 0; position < module.members.constants.count(); position += 1) {
        const id = module.members.constants.at(position);
        if (program.rows.moduleConstants.at(id).origin.node.same(origin.node)) return constantName(program, id);
    }
    return "a module";
}

// A mistake in this repository. It names what was written, so that it can be found.
function failed(program: Program, module: OutputModule, link: Link, cause: owned<Error>): InternalError {
    const origin = link.cause();
    const type = link.subject;
    const name = origin === null ? "a module" : nameAt(program, module, origin);
    const whole = type === null ? name : concat(concat(name, ", for the type "), textOfType(program, type));
    const text = concat("Internal error in the output of ", whole);
    return new InternalError(new Refusal(codeInternal, text, origin === null ? null : siteOf(program, origin)), move(cause));
}

// Writes the output module at this position of `links.modules`, and adds the runtime files that it uses.
export function emitModule(program: Program, layout: Layout, links: Links, file: uint32, runtime: mut<RuntimeFiles>): Tree | Refusal | InternalError {
    const module: borrow<OutputModule> = links.modules.at(file);
    const deep = limited(program, layout, module);
    if (deep !== null) return deep;
    let link = new Link(program, links, file);
    const exports = links.exports(file);
    try {
        writeAll(link, program, layout, module, exports);
    } catch (error) {
        return failed(program, module, link, move(error));
    }
    const refused = link.refusal(program);
    if (refused !== null) return refused;
    link.needs(runtime);
    link.finish();
    const empty = new Tree();
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}
