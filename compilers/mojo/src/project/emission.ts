import { kindVoid } from "@types/domains/domains";
import { validDriverIds } from "@program/rows/driver";
import { applicationEntry } from "../emit/adapters/driver.js";
import type { InstanceId } from "@core/storage/key";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { ArgumentPart, DeliveryPart, FieldPart, type TypeContents } from "@program/types/type-contents";
import { scalar } from "../layout/union.js";
import { raises } from "../layout/raising.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Refusal } from "@program/targets/refusal";
import { textOfType } from "@program/types/type-text";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import { kindCallable, kindTask, kindUnion, labelOf } from "@types/domains/domains";
import { placeText } from "../emit/frame/link.js";
import { faultFile } from "../runtime/files.js";
import { Descriptors, emitFault, emitFrames, emitModule, emitTypes, prepareFrames } from "../emit/module.js";
import { Layout } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { checkAttributes } from "../selection/attributes.js";
import { checkArguments } from "../selection/arguments.js";
import { OutputOrder, selectForOutput } from "../selection/exports.js";
import { framesModule } from "../selection/frames.js";
import { selectLinks } from "../selection/select.js";
import { filePath } from "../selection/qualification.js";
import { OutputNames } from "../selection/names.js";
import type { MojoOptions } from "../selection/options.js";
import { publicTypes, typesModule } from "../selection/structs.js";
import { MojoFile } from "./files.js";
import { ExportName, MojoExport, MojoManifest, MojoType } from "./manifest.js";
import { Entrance, startModule } from "./start.js";

export class MojoProject {
    readonly files: List<MojoFile>;
    readonly manifest: MojoManifest;

    constructor(files: owned<List<MojoFile>>, manifest: owned<MojoManifest>) {
        this.files = move(files);
        this.manifest = move(manifest);
    }
}

// One of the two is null.
export class MojoEmission {
    readonly project: MojoProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<MojoProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): MojoEmission {
    return new MojoEmission(null, diagnostic);
}

function describe(program: Program, layout: Layout, names: OutputNames, entries: List<Entry>): List<MojoExport> {
    let result = createList<MojoExport>();
    for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
        const entry = rowAt(entries, position);
        const instance = program.instance(entry.instance);
        const module = names.modules.path(instance.module);
        // A task keeps its error.
        const body = layout.bodies.instance(entry.instance);
        const fails = !names.frames.has(body) && raises(instance.code);
        const waits = program.types.kind(instance.signature.result).same(kindTask);
        const selected = new ExportName(program.module(entry.root).name, entry.name);
        appendRow(result, new MojoExport(selected, module, names.instance(entry.instance), fails, waits));
    }
    return move(result);
}

function parts(program: Program, contents: TypeContents, type: TypeId, row: mut<MojoType>): void {
    const fields = program.fieldsOf(type);
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.restricted) {
                appendRow(row.parts, concat(concat(field.name, ": "), textOfType(program, field.type)));
            }
        }
    }
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            appendRow(row.parts, textOfType(program, program.types.parameterType(type, i)));
        }
        appendRow(row.parts, concat("=> ", textOfType(program, program.types.resultType(type))));
    } else if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.alternativeCount(type); i += 1) {
            appendRow(row.parts, textOfType(program, program.types.alternative(type, i)));
        }
    } else if (fields === null) {
        for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
            const edge = contents.edge(at);
            if (is<ArgumentPart | DeliveryPart | FieldPart>(edge.path)) {
                appendRow(row.parts, textOfType(program, edge.type));
            }
        }
    }
    const seen = program.interfaceLayout(type);
    if (seen === null) {
        return;
    }
    for (let i: uint32 = 0; i < seen.requirements.count; i += 1) {
        const signature = program.requirement(program.requirementAt(type, i)).signature;
        let text = "(";
        for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
            const input = program.input(program.at(signature.inputs, j));
            text = concat(j === 0 ? text : concat(text, ", "), textOfType(program, input.type));
        }
        appendRow(row.parts, concat(concat(text, ") => "), textOfType(program, signature.result)));
    }
}

function definitions(
    program: Program,
    contents: TypeContents,
    names: OutputNames,
    visible: Uint32Vector,
): List<MojoType> {
    let result = createList<MojoType>();
    if (program.main !== null) {
        return move(result);
    }
    for (let i: uint32 = 0; i < names.structs.count(); i += 1) {
        const source = names.structs.row(i);
        if (scalar(program.types.kind(source.type)) || visible.at(source.type.position) === 0) {
            continue;
        }
        const home = source.module;
        const module = home === null ? typesModule : names.modules.path(home);
        const origin = source.origin;
        const site = origin === null ? null : placeText(program, origin);
        let row = new MojoType(module, source.name, labelOf(program.types.kind(source.type)), site, source.extended);
        for (let j: uint32 = 0; j < rowCount(source.aliases); j += 1) {
            appendRow(row.aliases, rowAt(source.aliases, j));
        }
        parts(program, contents, source.type, row);
        appendRow(result, move(row));
    }
    return move(result);
}

export function emitProject(program: Program, options: MojoOptions): MojoEmission {
    const selection = selectForOutput(program, options.entries, options.report, null, null);
    if (is<Refusal>(selection)) {
        return refused(selection);
    }
    const order = new OutputOrder(program, selection);
    return emitSelected(program, order, options, options.report, null, null);
}

// §34.6. A subscription has no native frame. Never give a native
// producer of the same checked type the subscription representation.
function checkSubscriptions(order: OutputOrder, names: OutputNames): Refusal | null {
    const subscribed = names.functions.subscription;
    if (subscribed === null) {
        return null;
    }
    const executor = names.executor;
    const selection: borrow<Selection> = order.selection;
    if (executor === null || !selection.index.body(selection.bodies.instance(executor.subscribe))) {
        return new Refusal("MOJO_LINK", "A suspension needs the checked subscription provider", null);
    }
    for (let i: uint32 = 0; i < rowCount(names.frames.answers); i += 1) {
        if (rowAt(names.frames.answers, i).result.same(subscribed)) {
            return new Refusal("MOJO_LINK", "A subscription and a native pending task need separate producers", null);
        }
    }
    return null;
}

function driverProblem(program: Program, selection: Selection): Refusal | null {
    if (!validDriverIds(selection.driver, program.instances(), program.externals())) {
        return new Refusal("MOJO_LINK", "Driver id outside the selected program", null);
    }
    const driver = selection.driver;
    const owner = driver.executor;
    if (owner !== null && owner.position >= program.types.count()) {
        return new Refusal("MOJO_LINK", "Driver executor outside the selected program", null);
    }
    const start = driver.start;
    if (start !== null) {
        const wrapper = program.instance(start);
        if (
            wrapper.form.waits ||
            wrapper.form.yields ||
            wrapper.signature.inputs.count !== 0 ||
            !program.types.kind(wrapper.signature.result).same(kindVoid) ||
            selection.needsExecutor(selection.bodies.instance(start))
        ) {
            return new Refusal("MOJO_LINK", "An application driver must start synchronously without inputs", null);
        }
    }
    return null;
}

export function emitSelected(
    program: Program,
    order: OutputOrder,
    options: MojoOptions,
    report: FailurePlan | null,
    executor: ExecutorPlan | null,
    idle: InstanceId | null,
): MojoEmission {
    const selection: borrow<Selection> = order.selection;
    const badDriver = driverProblem(program, selection);
    if (badDriver !== null) {
        return refused(badDriver);
    }
    const entries: borrow<List<Entry>> = selection.entries;
    const functions = selectLinks(program, order, options.links);
    if (is<Refusal>(functions)) {
        return refused(functions);
    }
    const layout = new Layout(program, selection, functions.calls());
    const invalid = checkArguments(program, layout, order, options.links);
    if (invalid !== null) {
        return refused(invalid);
    }
    // The provider table is shared with the executor. The report request is checked during selection.
    const factory =
        report !== null && selection.index.body(selection.bodies.instance(report.factory)) ? report.factory : null;
    const counter = idle !== null && selection.index.body(selection.bodies.instance(idle)) ? idle : null;
    let names = new OutputNames(program, order, layout, move(functions), entries, factory, executor, counter);
    const suspension = checkSubscriptions(order, names);
    if (suspension !== null) {
        return refused(suspension);
    }
    const problem = checkAttributes(program, layout, names, selection.attributes);
    if (problem !== null) {
        return refused(problem);
    }
    prepareFrames(program, layout, names, options.test);
    const visible = publicTypes(program, layout.contents, entries);
    let descriptors = new Descriptors(options.test, program.types.count());
    let files = createList<MojoFile>();
    for (let file: uint32 = 0; file < names.modules.count(); file += 1) {
        const tree = emitModule(program, layout, names, file, descriptors);
        appendRow(files, new MojoFile(filePath(names.modules.at(file).path), printModule(tree)));
    }
    if (factory !== null && report !== null) {
        const tree = emitFault(program, layout, names, report);
        appendRow(files, new MojoFile(filePath(faultFile), printModule(tree)));
    }
    const steps = layout.executor.previous() && (names.frames.stepped(layout) || rowCount(names.functions.edges) !== 0);
    const frames = steps ? printModule(emitFrames(program, layout, names, descriptors)) : null;
    if (names.structs.common() || layout.steps.any()) {
        const types = emitTypes(program, layout, names, descriptors, visible);
        if (types.items.count() !== 0) {
            appendRow(files, new MojoFile(filePath(typesModule), printModule(types)));
        }
    }
    if (frames !== null) {
        appendRow(files, new MojoFile(filePath(framesModule), frames));
    }
    const exports = describe(program, layout, names, entries);
    if (program.main !== null) {
        appendRow(files, application(program, layout, names, rowAt(exports, 0), steps));
    }
    let paths = createList<string>();
    for (let position: uint32 = 0; position < rowCount(files); position += 1) {
        appendRow(paths, rowAt(files, position).path);
    }
    const manifest = new MojoManifest(
        program.main !== null,
        move(paths),
        move(exports),
        definitions(program, layout.contents, names, visible),
    );
    return new MojoEmission(new MojoProject(move(files), move(manifest)), null);
}

function application(program: Program, layout: Layout, names: OutputNames, main: MojoExport, steps: boolean): MojoFile {
    const selection: borrow<Selection> = layout.selected;
    const entry = applicationEntry(selection.driver, rowAt(selection.entries, 0).instance);
    const instance = program.instance(entry);
    const index = layout.bodies.instance(entry);
    const looped = layout.executor.previous() && layout.looped(index);
    const place = placeText(program, instance.origin);
    const driver = names.driver;
    const name = new ExportName(main.root, main.name);
    let start = main;
    if (selection.driver.start !== null) {
        start = new MojoExport(
            name,
            names.modules.path(instance.module),
            names.instance(entry),
            raises(instance.code),
            false,
        );
    } else if (driver !== null) {
        start = new MojoExport(name, main.module, driver.start, true, false);
    }
    return startModule(new Entrance(start, looped, steps, place));
}
