// The functions and structs of Mojo behind the declarations without a body, as links of the backend.
// Not here: the comparison of one declaration (`libraries/native`), whether each function has one link (`src/selection/links`).
// Design: LLD 07 section 4, LLD 06 sections 7 and 8.
import { appendRow, createList, List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Plan } from "@command/project/plan";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalKey } from "@core/storage/key";
import { siteOf, SourceSite } from "@program/targets/refusal";
import { OutputOrder } from "../src/selection/exports";
import { linkBound, linkCallback, linkClass, linkExplicit, linkFunction, linkNeeds, linkParameter, linkTrait, linkValue } from "../src/index";
import { ExternalSite, ExternalType } from "../src/selection/native";
import { MojoOptions } from "../src/selection/options";
import { Reader } from "../libraries/describe";
import { DocModule, documentOf } from "../libraries/document";
import { has, modulePath } from "../libraries/homes";
import { NativeLink } from "../libraries/links";
import { Declaration, Expected, fieldProblem, implement, Member, structOf } from "../libraries/native";
import { runtime } from "../libraries/tool";

const code = "MOJO_LINK";

function supply(options: mut<MojoOptions>, row: NativeLink, id: string): void {
    linkFunction(options, id, row.module, row.owner, row.name);
    for (const conversion of row.conversions) linkValue(options, conversion);
    for (const callback of row.callbacks) linkCallback(options, callback.input, callback.module, callback.trait);
    linkNeeds(options, row.raises, row.looped, row.state);
}

// One declaration may have several applications with distinct result types.
function parameters(options: mut<MojoOptions>, found: NativeLink, position: uint32): void {
    for (const requirement of found.required) {
        let path = createList<uint32>();
        for (const index of requirement.path) appendRow(path, index);
        for (const trait of requirement.bound.split(" & ")) linkParameter(options, position, requirement.input, path, trait);
        if (requirement.explicit !== null) linkExplicit(options, position, requirement.explicit);
    }
}

export function supplied(program: Program, order: OutputOrder, options: mut<MojoOptions>, reader: Reader, modules: Map<string, string[]>): void {
    for (const row of reader.handles) linkClass(options, row.id, row.module, row.name);
    let needed = new Map<string, uint32>();
    for (let i: uint32 = 0; i < reader.links.count; i += 1) {
        const row: borrow<NativeLink> = reader.links[i];
        supply(options, row, row.id);
        if (row.required.count > 0) needed.set(row.id, i);
        if (modules.has(row.id)) for (const id of modules[row.id]) {
            supply(options, row, id);
            if (row.required.count > 0) needed.set(id, i);
        }
    }
    if (needed.count === 0) return;
    for (let i: uint32 = 0; i < order.externals.count(); i += 1) {
        const key = order.externals.at(i);
        const id = program.external(key).rules.id;
        if (needed.has(id)) parameters(options, reader.links[needed[id]], key.position);
    }
}

export function link(program: Program, order: OutputOrder, plan: Plan, options: mut<MojoOptions>, output: mut<Output>): string[] {
    let files = new Natives();
    let archives: string[] = [];
    let included = new Set<string>();
    for (let i: uint32 = 0; i < order.providers.count(); i += 1) {
        const use = rowAt(order.selection.demand, order.providers.at(i));
        const at = siteOf(program, use.origin);
        const key = use.subject;
        if (is<Id<TypeRow>>(key)) {
            const layout = program.classLayout(key);
            if (layout === null || layout.form.external === null) throw new Error("A selected native type needs its external id");
            if (layout.form.runtime !== null) continue;
            files.type(new ExternalType(program, layout.form.external, layout), plan, options, output, at);
        } else if (is<Id<ExternalKey>>(key)) {
            const external = program.external(key);
            if (external.rules.effects.runtime !== null || external.rules.effects.foreignModule !== null) continue;
            const foreign = external.rules.effects.foreign;
            if (foreign !== null) {
                // The build line targets the current CPU. One verified real path can supply several symbols.
                const linux = plan.linux;
                if (linux === null) {
                    output.refuseAt(at.instance, at.source, at.start, code, "No archive target for this Mojo installation");
                    return [];
                }
                const owner = program.module(external.module).packageInstance;
                const path = output.archive(owner, foreign.archive, linux ? "linux" : "macos", foreign.symbol);
                if (path === null) return [];
                options.links.archive(key);
                if (!included.has(path)) { included.add(path); archives.add(path); }
                continue;
            }
            const site = new ExternalSite(program, external);
            if (site.intrinsic) continue;
            const found = files.site(site, plan, output, at);
            if (found !== null) files.supply(found, key.position, options);
        }
        if (output.refusals.count > 0) return [];
    }
    return move(archives);
}

// The native files of one package, as `mojo doc` describes them.
class NativePackage {
    readonly folder: string;
    // The package in the output, such as `tsonic_native.app`.
    readonly name: string;
    modules: DocModule[];
    // Why Mojo cannot read it, or null.
    failure: string | null;

    constructor(folder: string, name: string, project: string) {
        this.folder = folder;
        this.name = name;
        this.modules = [];
        this.failure = null;
        if (!existsSync(join(folder, "__init__.mojo"))) return;
        try {
            this.modules = documentOf(project, folder, runtime(), true, "");
        } catch (error) {
            this.failure = error.message;
        }
    }

    // The module of the native file at a path.
    module(path: string): borrow<DocModule | null, this> {
        const wanted = this.inside(path);
        for (const module of this.modules) if (module.path === wanted) return module;
        return null;
    }

    // `views.render` for the file `views/render.mojo` in the folder.
    inside(path: string): string {
        const name = relative(this.folder, path).split(".mojo")[0];
        return (name.endsWith("/__init__") ? name.split("/__init__")[0] : name).split("/").join(".");
    }
    path(path: string): string { return modulePath(this.name, this.inside(path)); }
}

// The file for a module: `fs.mojo`, or `fs/__init__.mojo` beside the native files of a folder `fs`.
function fileOf(path: string): string {
    if (existsSync(path)) return path;
    const folder = join(path.split(".mojo")[0], "__init__.mojo");
    return existsSync(folder) ? folder : path;
}

class Natives {
    private packages: Map<string, NativePackage>;
    // Supply each shared id once. Its applications can need different type arguments.
    private known: Set<string>;

    constructor() {
        this.packages = new Map<string, NativePackage>();
        this.known = new Set<string>();
    }

    // Finds the module of a native file, or writes what is wrong with it.
    private find(this: mut<Natives>, site: ExternalType | ExternalSite, name: string, plan: Plan, output: mut<Output>, at: SourceSite): string | null {
        const instance = site.instance;
        const source = site.source;
        const native = plan.native(instance, source);
        if (native === null) return null;
        const path = fileOf(native);
        if (!existsSync(path)) return this.refuse(at, `There is no native file ${shown(native)} for ${name}.`, output);
        if (!this.packages.has(instance)) {
            const own = instance.split(".").join("_").split("/").join("_");
            output.link(`tsonic_native/${own}`, instance);
            this.packages.set(instance, new NativePackage(plan.nativeFolder(instance), `tsonic_native.${own}`, plan.folder));
        }
        const files: borrow<NativePackage> = this.packages[instance];
        const failure = files.failure;
        if (failure !== null) return this.refuse(at, `Mojo cannot read the native files of this package. ${failure}`, output);
        return path;
    }

    private missing(at: SourceSite, path: string, output: mut<Output>): null {
        const message = `The folder of ${shown(path)} is no package of Mojo. It needs a file __init__.mojo, which can be empty.`;
        return this.refuse(at, message, output);
    }

    private refuse(at: SourceSite, sentence: string, output: mut<Output>): null {
        output.refuseAt(at.instance, at.source, at.start, code, sentence);
        return null;
    }

    type(this: mut<Natives>, row: ExternalType, plan: Plan, options: mut<MojoOptions>, output: mut<Output>, at: SourceSite): void {
        const path = this.find(row, row.name, plan, output, at);
        if (path === null) return;
        const module = this.packages[row.instance].module(path);
        if (module === null) {
            this.missing(at, path, output);
            return;
        }
        const struct = structOf(module, row.name);
        if (struct === null) {
            this.refuse(at, `The native file ${shown(path)} has no struct ${row.name}.`, output);
            return;
        }
        if (row.identity && !has(struct.traits, "Identifiable")) {
            this.refuse(at, `The handle ${row.name} with identity needs Identifiable in Mojo.`, output);
            return;
        }
        if (struct.parameters.count !== row.parameters) {
            this.refuse(at, `The native struct ${row.name} needs ${row.parameters} type parameters.`, output);
            return;
        }
        for (let i: uint32 = 0; i < rowCount(row.fields); i += 1) {
            const field = rowAt(row.fields, i);
            const problem = fieldProblem(struct, row.receiver, field.name, field.type);
            if (problem !== null) {
                output.refuseAt(row.instance, row.source, field.start, code, problem);
                return;
            }
        }
        for (let i: uint32 = 0; i < row.parameters; i += 1) {
            for (const trait of struct.parameters[i].bound.split(" & ")) linkBound(options, row.id, i, trait);
        }
        for (const trait of struct.traits) linkTrait(options, row.id, trait);
        linkClass(options, row.id, this.packages[row.instance].path(path), row.name);
    }

    site(this: mut<Natives>, row: ExternalSite, plan: Plan, output: mut<Output>, at: SourceSite): NativeLink | null {
        const path = this.find(row, row.declaringClass ?? row.name, plan, output, at);
        if (path === null) return null;
        const files: borrow<NativePackage> = this.packages[row.instance];
        const module: borrow<DocModule | null> = files.module(path);
        if (module === null) return this.missing(at, path, output);
        const found = implement(declarationOf(row), module, files.path(path));
        if (is<NativeLink>(found)) return move(found);
        return this.refuse(at, `The native file ${shown(path)} ${found}.`, output);
    }

    supply(this: mut<Natives>, found: NativeLink, position: uint32, options: mut<MojoOptions>): void {
        if (this.known.add(found.id)) supply(options, found, found.id);
        parameters(options, found, position);
    }
}

function declarationOf(row: ExternalSite): Declaration {
    let inputs: Expected[] = [];
    for (let position: uint32 = 0; position < rowCount(row.inputs); position += 1) {
        const input = rowAt(row.inputs, position);
        inputs.add(new Expected(input.convention, input.type, input.callback, input.listOfCallbacks, input.projected));
    }
    const result = new Expected(row.result.convention, row.result.type, row.result.callback, false, false);
    const name = row.constructs ? "__init__" : row.name;
    const member = new Member(row.id, row.declaringClass ?? "", name);
    let declaration = new Declaration(member, row.method, row.fails, move(inputs), move(result));
    for (let i: uint32 = 0; i < rowCount(row.providers); i += 1) declaration.providers.add(rowAt(row.providers, i));
    declaration.rawSpan = row.rawSpan;
    return move(declaration);
}
