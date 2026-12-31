import { IdList } from "@base/identity/list";
import { fieldKeyed, fieldRow, keyField } from "./values/place.js";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey, ModuleConstantId } from "@core/storage/key";
import { type List, rowAt, rowCount } from "@platform/list";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { textOfInstance, textOfType } from "@program/types/type-text";
import { type origins, type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { RuntimeFiles } from "../runtime/files.js";
import { codeAttribute, codeInternal, InternalError } from "../selection/diagnostic.js";
import { constantName, type ExportLink, type Links } from "../selection/links.js";
import type { OutputModule } from "../selection/modules.js";
import { ClassItem, Method, ConstantItem, Export, FunctionItem, Reexport } from "../tree/module.js";
import { Tree } from "../tree/tree.js";
import { functionNote, typeNotes } from "./attributes.js";
import { type SelectedBody, ConstructorBody, Host } from "@program/targets/control/bodies";
import { Anonymous, Arrow } from "../tree/expression.js";
import { writeBody } from "./body.js";
import { newConstant } from "./values/constant.js";
import { writeHelpers } from "./adapters/helper.js";
import { classNote, declarationNote, fieldNote } from "../tree/mark.js";
import { annotate, itemSite, Link } from "./frame/link.js";
import { projectCleanup } from "./cleanup/entries.js";
import { selectedBody, Source } from "./frame/source.js";

export function checkAttributes(program: Program, attributes: List<uint32>): Refusal | null {
    for (let index: uint32 = 0; index < rowCount(attributes); index += 1) {
        const row = program.attributes.at(rowAt(attributes, index));
        if (!row.library && (row.core === null || !row.core.same(attrCname))) {
            continue;
        }
        const message = concat("JavaScript does not support attribute ", row.marker);
        return new Refusal(codeAttribute, message, siteOf(program, row.site));
    }
    return null;
}

export function routineSource(program: Program, layout: Layout, number: uint32): origins<Source, program | layout> {
    const body = selectedBody(layout.selection, number, new Host());
    const cleanup = projectCleanup(body);
    return new Source(program, layout, body, move(cleanup));
}

function closures(link: mut<Link>, program: Program, layout: Layout): void {
    for (let number = link.nextClosure(); number !== null; number = link.nextClosure()) {
        const source = routineSource(program, layout, number);
        const written = writeBody(link, source);
        const site = link.creation();
        if (site === null) {
            throw new Error("Missing lexical creation");
        }
        const expression = site.expression;
        const value: Anonymous | Arrow = written.form.star
            ? written
            : new Arrow(written.routine, false, written.form.waits);
        link.tree.completeFunction(expression, value);
    }
}

function routineOf(link: mut<Link>, program: Program, source: Source, id: InstanceId): FunctionItem {
    link.begin(program, id);
    const body: borrow<SelectedBody> = source.body;
    link.tree.routine = body.number;
    const written = writeBody(link, source);
    const binding = link.host(program, body.number);
    functionNote(link.tree, program, id, binding);
    annotate(link.tree, program, itemSite(program, id), declarationNote, binding.position);
    closures(link, program, source.layout);
    link.tree.routine = null;
    return new FunctionItem(binding, written.form, written.routine);
}

function writeFunction(link: mut<Link>, program: Program, layout: Layout, number: uint32): void {
    if (layout.classes.method(number)) {
        return;
    }
    const source = routineSource(program, layout, number);
    const id = source.body.id;
    if (!is<Id<InstanceKey>>(id)) {
        throw new Error("Lexical closure scheduled as a module definition");
    }
    const row = program.instance(id);
    const maker = routineOf(link, program, source, id);
    if (number >= layout.selection.facts.bodies.count) {
        link.item(maker);
        const name = link.links.variant(number);
        link.item(new Export(maker.binding, name));
        return;
    }
    const type = row.signature.result;
    if (is<ConstructorBody>(source.body.form)) {
        const owner = program.classLayout(type);
        if (owner !== null) {
            annotate(link.tree, program, siteOf(program, owner.origin), classNote, maker.binding.position);
        }
    }
    if (!layout.classes.constructs(program, id)) {
        return link.item(maker);
    }
    const count = layout.shapes.object(type).fields.count;
    let fields = new IdList<string>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldRow(source, type, i);
        const property = link.tree.properties.add(field.name);
        fields.append(property);
        const origin = field.origin;
        if (origin !== null) {
            annotate(link.tree, program, siteOf(program, origin), fieldNote, property.position);
        }
        if (fieldKeyed(source, type, i)) {
            fields.append(link.tree.properties.add(keyField(source, type, i)));
        }
    }
    let methods = new IdList<Method>();
    for (let cursor = layout.classes.first(type); cursor !== 0; cursor = layout.classes.after(cursor)) {
        const method = new Id<InstanceKey>(cursor - 1);
        const inside = routineSource(program, layout, method.position);
        const body = routineOf(link, program, inside, method);
        const name = layout.classes.name(method);
        if (name === null) {
            link.tree.requireRoot("Symbol");
        }
        methods.append(link.tree.methods.add(new Method(name, body)));
    }
    const properties = link.tree.properties.run(fields);
    const members = link.tree.methods.run(methods);
    link.item(new ClassItem(maker, properties, members));
}

function writeGlobal(link: mut<Link>, program: Program, layout: Layout, id: ModuleConstantId): void {
    const row = program.constant(id);
    link.begin(program, id);
    const value = newConstant(link, program, layout, row.value);
    const binding = link.constantBinding(program, id);
    annotate(link.tree, program, itemSite(program, id), declarationNote, binding.position);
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
    const other = link.links.host(module.module, target.position);
    if (other !== null) {
        link.item(new Reexport(other.specifier, other.name, row.name));
        return;
    }
    const binding = link.instance(program, target);
    link.item(new Export(binding, row.name));
}

// Everything that the module contains. The order is that of the items.
function writeAll(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    module: OutputModule,
    exports: List<ExportLink>,
): void {
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        writeFunction(link, program, layout, module.functions.at(position));
    }
    for (let position: uint32 = 0; position < module.constants.count(); position += 1) {
        writeGlobal(link, program, layout, module.constants.at(position));
    }
    for (let position: uint32 = 0; position < rowCount(exports); position += 1) {
        writeExport(link, program, module, rowAt(exports, position));
    }
    writeHelpers(link, program, layout);
    typeNotes(link, program, module);
}

// A mistake in this repository. It names what was written, so that it can be found.
function failed(program: Program, link: Link, cause: owned<Error>): InternalError {
    const item = link.cause();
    const origin = item === null ? null : itemSite(program, item);
    const type = link.subject;
    const name =
        item === null
            ? "a module"
            : is<Id<InstanceKey>>(item)
              ? textOfInstance(program, item)
              : constantName(program, item);
    const whole = type === null ? name : concat(concat(name, ", for the type "), textOfType(program, type));
    const text = concat("Internal error in the output of ", whole);
    return new InternalError(new Refusal(codeInternal, text, origin), move(cause));
}

// Writes the output module at this position of `links.modules`, and adds the runtime files that it uses.
export function emitModule(
    program: Program,
    layout: Layout,
    links: Links,
    file: uint32,
    runtime: mut<RuntimeFiles>,
): Tree | Refusal | InternalError {
    const module: borrow<OutputModule> = links.modules.at(file);
    let link = new Link(program, links, file, layout.selection.facts.names);
    const exports = links.exports(file);
    try {
        writeAll(link, program, layout, module, exports);
    } catch (error) {
        return failed(program, link, move(error));
    }
    const refused = link.refusal(program);
    if (refused !== null) {
        return refused;
    }
    link.needs(runtime);
    link.finish();
    const empty = new Tree("");
    const tree = move(link.tree);
    link.tree = move(empty);
    return move(tree);
}
