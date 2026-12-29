import { runtimeInstallFailure } from "../runtime/catalog.js";
import { type Expression, FieldValue } from "../tree/expression.js";
import { StartItem } from "../tree/module.js";
import { integer, object, reference } from "./frame/expression.js";
import { IdList } from "@base/identity/list";
import { fieldKeyed, fieldRow, keyField } from "./values/place.js";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey, ModuleConstantId } from "@core/storage/key";
import { type List, rowAt, rowCount } from "@platform/list";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { textOfInstance, textOfType } from "@program/types/type-text";
import { type borrow, type Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { RuntimeFiles } from "../runtime/files.js";
import { codeAttribute, codeInternal, codeLimit, inInstance, InternalError } from "../selection/diagnostic.js";
import { constantName, type ExportLink, type Links } from "../selection/links.js";
import type { OutputModule } from "../selection/modules.js";
import { ClassItem, Method, ConstantItem, Export, FunctionItem, Reexport } from "../tree/module.js";
import { Tree } from "../tree/tree.js";
import { functionNote, typeNotes } from "./attributes.js";
import { writeBody } from "./body.js";
import { newConstant } from "./values/constant.js";
import { atEntry } from "./control/suspend.js";
import { tooDeep } from "./control/depth.js";
import { Frame } from "./frame/frame.js";
import { writeHelpers } from "./adapters/helper.js";
import { itemOrigin, Link } from "./frame/link.js";
import { Plan } from "./slots/plan.js";
import { Source } from "./frame/source.js";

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

function limited(program: Program, layout: Layout, module: OutputModule): Refusal | null {
    for (let position: uint32 = 0; position < module.functions.count(); position += 1) {
        const id = module.functions.at(position);
        const origin = tooDeep(program, layout.bodies, id);
        if (origin !== null) {
            return inInstance(
                program,
                id,
                new Refusal(codeLimit, "Statements are nested too deep", siteOf(program, origin)),
            );
        }
    }
    return null;
}

function routineOf(link: mut<Link>, program: Program, source: Source, id: InstanceId): FunctionItem {
    link.begin(program, id);
    const plan = new Plan(source);
    let frame = new Frame(link, source.code.body.slotCount());
    const written = writeBody(frame, source, plan);
    const binding = link.instance(program, id);
    functionNote(link.tree, program, id, binding);
    const routine = link.links.published(id) ? atEntry(link, source, written.routine) : written.routine;
    return new FunctionItem(binding, written.form, routine);
}

function writeFunction(link: mut<Link>, program: Program, layout: Layout, id: InstanceId): void {
    if (layout.classes.method(id.position)) {
        return;
    }
    const row = program.instance(id);
    const source = new Source(program, layout, row.code, id.position, row.form);
    const maker = routineOf(link, program, source, id);
    if (!layout.classes.constructs(program, id)) {
        return link.item(maker);
    }
    const type = row.signature.result;
    const count = layout.shapes.object(type).fields.count;
    let fields = new IdList<string>();
    for (let i: uint32 = 0; i < count; i += 1) {
        fields.append(link.tree.properties.add(fieldRow(source, type, i).name));
        if (fieldKeyed(source, type, i)) {
            fields.append(link.tree.properties.add(keyField(source, type, i)));
        }
    }
    let methods = new IdList<Method>();
    for (let cursor = layout.classes.first(type); cursor !== 0; cursor = layout.classes.after(cursor)) {
        const method = new Id<InstanceKey>(cursor - 1);
        const member = program.instance(method);
        const inside = new Source(program, layout, member.code, method.position, member.form);
        const body = routineOf(link, program, inside, method);
        methods.append(link.tree.methods.add(new Method(layout.classes.name(program, method), body)));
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

// Import the selected home before executing a consumer. Install once, in that home.
function writeFailure(link: mut<Link>, program: Program, layout: Layout, module: OutputModule): void {
    const factory = link.links.report.factory;
    if (factory === null) {
        return;
    }
    const binding = link.instance(program, factory);
    if (!program.instance(factory).module.same(module.module)) {
        return;
    }
    let tags = new IdList<FieldValue>();
    for (let i: uint32 = 0; i < rowCount(link.links.report.kinds); i += 1) {
        const kind = rowAt(link.links.report.kinds, i);
        const tag = integer(link.tree, layout.tags.at(kind.type));
        tags.append(link.tree.fields.add(new FieldValue(kind.name, tag)));
    }
    let inputs = new IdList<Expression>();
    inputs.append(reference(link.tree, binding));
    inputs.append(object(link.tree, tags));
    const installation = link.invoke(runtimeInstallFailure, inputs);
    link.item(new StartItem(installation));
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
    const origin = item === null ? null : itemOrigin(program, item);
    const type = link.subject;
    const name =
        item === null
            ? "a module"
            : is<Id<InstanceKey>>(item)
              ? textOfInstance(program, item)
              : constantName(program, item);
    const whole = type === null ? name : concat(concat(name, ", for the type "), textOfType(program, type));
    const text = concat("Internal error in the output of ", whole);
    return new InternalError(
        new Refusal(codeInternal, text, origin === null ? null : siteOf(program, origin)),
        move(cause),
    );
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
    const deep = limited(program, layout, module);
    if (deep !== null) {
        return deep;
    }
    let link = new Link(program, links, file);
    const exports = links.exports(file);
    try {
        writeFailure(link, program, layout, module);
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
