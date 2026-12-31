import { declarations } from "./declarations.js";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { checkAttributes, emitModule } from "../emit/module.js";
import { libraryTask } from "@names/declarations/standard";
import { LibraryType } from "@types/rows/type-rows";
import { Layout } from "../layout/layout.js";
import { printModule } from "../printer/module.js";
import { RuntimeFiles } from "../runtime/files.js";
import { InternalError } from "../selection/diagnostic.js";
import { Host } from "@program/targets/control/bodies";
import { inBody } from "../selection/diagnostic.js";
import { checkAsync } from "../selection/async.js";
import { checkExportNames } from "../selection/exports.js";
import { selectLinks } from "../selection/library.js";
import { Links } from "../selection/links.js";
import { OutputModules } from "../selection/modules.js";
import { checkOwners } from "../selection/owners.js";
import { type JavaScriptOptions, type Profile, profileWorker } from "../selection/options.js";
import type { JavaScriptRequest } from "../selection/request.js";
import { JavaScriptFile } from "./files.js";
import { bindingRows, exportRows, type JavaScriptBinding, type JavaScriptExport } from "./manifest.js";
import { checkDevice, checkDriver } from "../selection/failure.js";
import { startModule, startPath } from "./start.js";

export { JavaScriptFile } from "./files.js";

// The thread that the output is for, and the file that starts an application.
export class Startup implements ImplicitlyCopyable {
    readonly profile: string;
    readonly launcher: string | null;

    constructor(profile: Profile, launcher: string | null) {
        this.profile = profile.label;
        this.launcher = launcher;
    }
}

export class JavaScriptProject {
    declarations: List<JavaScriptFile>;
    readonly files: List<JavaScriptFile>;
    // The names of the runtime files that the caller copies.
    readonly runtime: List<string>;
    readonly profile: string;
    readonly launcher: string | null;
    readonly exports: List<JavaScriptExport>;
    readonly bindings: List<JavaScriptBinding>;

    constructor(
        files: owned<List<JavaScriptFile>>,
        runtime: owned<List<string>>,
        startup: Startup,
        exports: owned<List<JavaScriptExport>>,
        bindings: owned<List<JavaScriptBinding>>,
    ) {
        this.declarations = createList<JavaScriptFile>();
        this.files = move(files);
        this.runtime = move(runtime);
        this.profile = startup.profile;
        this.launcher = startup.launcher;
        this.exports = move(exports);
        this.bindings = move(bindings);
    }
}

// Either the project or the diagnostic is null. `internal` is there if a mistake in this repository is the reason.
export class JavaScriptEmission {
    readonly project: JavaScriptProject | null;
    readonly diagnostic: Refusal | null;
    readonly internal: InternalError | null;

    constructor(
        project: owned<JavaScriptProject | null>,
        diagnostic: Refusal | null,
        internal: owned<InternalError | null>,
    ) {
        this.internal = move(internal);
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): JavaScriptEmission {
    return new JavaScriptEmission(null, diagnostic, null);
}

function runtimeNames(runtime: RuntimeFiles): List<string> {
    let names = createList<string>();
    for (let position: uint32 = 0; position < runtime.count(); position += 1) {
        appendRow(names, runtime.at(position));
    }
    return move(names);
}

// The output files, or the first problem.
function translate(
    program: Program,
    layout: Layout,
    links: Links,
    runtime: mut<RuntimeFiles>,
): List<JavaScriptFile> | Refusal | InternalError {
    let files = createList<JavaScriptFile>();
    for (let file: uint32 = 0; file < links.modules.count(); file += 1) {
        const tree = emitModule(program, layout, links, file, runtime);
        if (is<Refusal>(tree)) {
            return tree;
        }
        if (is<InternalError>(tree)) {
            return move(tree);
        }
        let printed = printModule(tree);
        const sources = move(printed.sources);
        printed.sources = null;
        appendRow(
            files,
            new JavaScriptFile(links.modules.at(file).path, printed.text, move(sources), printed.mappings),
        );
    }
    return move(files);
}

export function emitProject(request: JavaScriptRequest, options: JavaScriptOptions): JavaScriptEmission {
    const program: borrow<Program> = request.program;
    const driver = checkDriver(program, request.selection);
    if (driver !== null) {
        return refused(driver);
    }
    const conflict = checkExportNames(program, request.selection.facts.entries);
    if (conflict !== null) {
        return refused(conflict);
    }
    const attribute = checkAttributes(program, request.selection.facts.attributes);
    if (attribute !== null) {
        return refused(attribute);
    }
    const layout = new Layout(program, request.selection, options.profile.same(profileWorker), options.test);
    const functions = selectLinks(request, layout.shapes, options.links);
    if (is<Refusal>(functions)) {
        return refused(functions);
    }
    const owner = checkOwners(program, layout);
    if (owner !== null) {
        return refused(owner);
    }
    const device = checkDevice(program, request.selection);
    if (device !== null) {
        return refused(device);
    }
    for (let i: uint32 = 0; i < request.bodies.count(); i += 1) {
        const number = request.bodies.at(i);
        const body = request.selection.body(number, new Host());
        const waiting = checkAsync(program, layout, body);
        if (waiting !== null) {
            return refused(inBody(program, body, waiting));
        }
    }
    const modules = new OutputModules(program, request.selection);
    const links = new Links(program, request.selection.facts.entries, request, layout, move(modules), move(functions));
    const exports = exportRows(program, layout, links, request.selection);
    if (is<Refusal>(exports)) {
        return refused(exports);
    }
    let runtime = new RuntimeFiles();
    let files = translate(program, layout, links, runtime);
    if (is<Refusal>(files)) {
        return refused(files);
    }
    if (is<InternalError>(files)) {
        const diagnostic = files.diagnostic;
        return new JavaScriptEmission(null, diagnostic, move(files));
    }
    const application = program.main !== null;
    const start = request.selection.facts.driver.start;
    if (application && start !== null) {
        const launch = links.launcher(start);
        appendRow(files, startModule(launch.specifier, launch.name, false));
    } else if (application) {
        const main = rowAt(request.selection.facts.entries, 0);
        // The body of an `async` function has no result itself, so the signature says it.
        const result = program.types.at(program.instance(main.instance).signature.result).shape;
        const waits = is<LibraryType>(result) && result.family.same(libraryTask);
        const entry = rowAt(exports, 0);
        appendRow(files, startModule(entry.module, entry.name, waits));
    }
    const startup = new Startup(options.profile, application ? startPath : null);
    const bindings = bindingRows(program, request.externals, links.functions);
    let project = new JavaScriptProject(move(files), runtimeNames(runtime), startup, move(exports), move(bindings));
    if (!application) {
        project.declarations = declarations(program, layout, links.modules, request.selection, project.exports);
    }
    return new JavaScriptEmission(move(project), null, null);
}
