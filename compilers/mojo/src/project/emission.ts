import { Host, Ordinary } from "@program/targets/control/bodies";
import type { Assembly, Program } from "@program/rows/program";
import { SelectionIssue, type Selection } from "@program/targets/publication/select";
import { exportIssue, OutputOrder, selectExports } from "../selection/exports.js";
import { kindVoid, kindCallable, kindTask, kindUnion, labelOf } from "@types/domains/domains";
import { applicationEntry } from "../emit/adapters/driver.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { ArgumentPart, DeliveryPart, FieldPart, type TypeContents } from "@program/types/type-contents";
import { scalar } from "../layout/union.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Definitions } from "@program/targets/definitions";
import { Requirements } from "@program/targets/needs/carry";
import { Needs } from "@program/targets/needs/sites";
import { WrittenDefinitions } from "@program/targets/needs/supply";
import { Refusal, siteOf } from "@program/targets/refusal";
import { textOfType } from "@program/types/type-text";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";
import { placeText } from "../emit/frame/link.js";
import { Descriptors, emitModule, emitTypes } from "../emit/module.js";
import { MojoLanguage } from "../layout/generic/answers.js";
import { Layout, LayoutOrder, Templates } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { checkAttributes } from "../selection/attributes.js";
import { checkArguments } from "../selection/arguments.js";
import { selectLinks } from "../selection/select.js";
import { filePath } from "../selection/qualification.js";
import { checkPublic, OutputNames } from "../selection/names.js";
import type { MojoOptions } from "./options.js";
import { typesModule } from "../selection/structs.js";
import { identityFile, MojoFile } from "./files.js";
import { ExportName, MojoExport, MojoManifest, MojoType } from "./manifest.js";
import { startModule } from "./start.js";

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
        const fails = !names.frames.has(body) && layout.selected.facts.failures.body(body);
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
        const site = origin === null ? null : placeText(program, siteOf(program, origin));
        let row = new MojoType(module, source.name, labelOf(program.types.kind(source.type)), site, source.extended);
        for (let j: uint32 = 0; j < rowCount(source.aliases); j += 1) {
            appendRow(row.aliases, rowAt(source.aliases, j));
        }
        parts(program, contents, source.type, row);
        appendRow(result, move(row));
    }
    return move(result);
}

export function emitProject(assembly: mut<Assembly>, options: MojoOptions): MojoEmission {
    const selection = selectExports(assembly, options.entries);
    const program: borrow<Program> = assembly.program;
    if (is<SelectionIssue>(selection)) {
        return refused(exportIssue(program, options.entries, selection));
    }
    const order = new OutputOrder(program, selection, options.styleNames);
    return emitSelected(program, order, options);
}

// The selected entry must be callable directly by the native process.
function driverProblem(program: Program, selection: Selection): Refusal | null {
    const driver = selection.facts.driver;
    const start = driver.start;
    if (start !== null) {
        const number = selection.facts.bodies.instance(start);
        const wrapper = selection.body(number, new Host());
        if (
            !is<Ordinary>(wrapper.form) ||
            wrapper.signature.receiver !== null ||
            rowCount(wrapper.signature.parameters) !== 0 ||
            !program.types.kind(wrapper.signature.result.type).same(kindVoid) ||
            selection.facts.needsExecutor(number)
        ) {
            return new Refusal("MOJO_LINK", "An application driver must start synchronously without inputs", null);
        }
    }
    return null;
}

export function emitSelected(program: Program, order: OutputOrder, options: MojoOptions): MojoEmission {
    const selection: borrow<Selection> = order.selection;
    const badDriver = driverProblem(program, selection);
    if (badDriver !== null) {
        return refused(badDriver);
    }
    const entries: borrow<List<Entry>> = selection.facts.entries;
    const functions = selectLinks(program, order, options.links);
    if (is<Refusal>(functions)) {
        return refused(functions);
    }
    const needs = new Needs(program, selection);
    const source = new Definitions(program, selection);
    const forms = functions.uniform(program, order.externals);
    const requirements = new Requirements(program, selection, needs, forms, new MojoLanguage());
    const written = new WrittenDefinitions(program, selection, requirements);
    const templates = new Templates(source, requirements, written);
    const positions = new LayoutOrder(order.bodies, order.types);
    const layout = new Layout(program, selection, functions.calls(), positions, templates);
    const conflict = checkPublic(program, order);
    if (conflict !== null) {
        return refused(conflict);
    }
    const invalid = checkArguments(program, layout, order, options.links);
    if (invalid !== null) {
        return refused(invalid);
    }
    let names = new OutputNames(program, order, layout, move(functions));
    const problem = checkAttributes(program, layout, names, selection.facts.attributes);
    if (problem !== null) {
        return refused(problem);
    }
    let descriptors = new Descriptors(options.test, program.types.count());
    let files = createList<MojoFile>();
    let identity = false;
    for (let file: uint32 = 0; file < names.modules.count(); file += 1) {
        const tree = emitModule(program, layout, names, file, descriptors);
        if (is<Refusal>(tree)) {
            return refused(tree);
        }
        identity = identity || tree.usesIdentity;
        appendRow(files, new MojoFile(filePath(names.modules.at(file).path), printModule(tree)));
    }
    if (names.structs.common() || layout.shared() || names.frames.stepped(program, layout)) {
        const types = emitTypes(program, layout, names, descriptors, names.visible);
        if (types.items.count() !== 0) {
            identity = identity || types.usesIdentity;
            appendRow(files, new MojoFile(filePath(typesModule), printModule(types)));
        }
    }
    const exports = describe(program, layout, names, entries);
    if (program.main !== null) {
        appendRow(files, application(program, layout, names, rowAt(exports, 0)));
    }
    if (identity) {
        const declaration = identityFile(files);
        appendRow(files, declaration);
    }
    let paths = createList<string>();
    for (let position: uint32 = 0; position < rowCount(files); position += 1) {
        appendRow(paths, rowAt(files, position).path);
    }
    const manifest = new MojoManifest(
        program.main !== null,
        move(paths),
        move(exports),
        definitions(program, layout.contents, names, names.visible),
    );
    return new MojoEmission(new MojoProject(move(files), move(manifest)), null);
}

function application(program: Program, layout: Layout, names: OutputNames, main: MojoExport): MojoFile {
    if (layout.selected.facts.driver.start === null) {
        return startModule(main.module, main.symbol, main.fails);
    }
    const entry = applicationEntry(layout.selected.facts.driver, rowAt(layout.selected.facts.entries, 0).instance);
    const instance = program.instance(entry);
    return startModule(
        names.modules.path(instance.module),
        names.instance(entry),
        layout.selected.facts.failures.body(layout.bodies.instance(entry)),
    );
}
