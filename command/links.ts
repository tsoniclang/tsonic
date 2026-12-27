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
import { externalClasses, externals, linkBound, linkCallback, linkClass, linkExplicit, linkFunction, linkNeeds, linkParameter, linkTrait, linkValue } from "../src/index";
import { ExternalSite, ExternalType } from "../src/selection/native";
import { MojoOptions } from "../src/selection/options";
import { Reader } from "../libraries/describe";
import { DocModule, documentOf } from "../libraries/document";
import { has, modulePath } from "../libraries/homes";
import { NativeLink } from "../libraries/links";
import { Declaration, Expected, fieldProblem, implement, Member, structOf } from "../libraries/native";
import { runtime } from "../libraries/tool";

const code = "MOJO_LINK";

function supply(options: mut<MojoOptions>, row: NativeLink): void {
    linkFunction(options, row.id, row.module, row.owner, row.name);
    for (const conversion of row.conversions) linkValue(options, conversion);
    for (const callback of row.callbacks) linkCallback(options, callback.input, callback.module, callback.trait);
    linkNeeds(options, row.raises, row.looped, row.state);
}

export function link(program: Program, plan: Plan, options: mut<MojoOptions>, reader: Reader, output: mut<Output>): void {
    for (const row of reader.links) supply(options, row);
    let files = new Natives();
    const classes = externalClasses(program);
    for (let position: uint32 = 0; position < rowCount(classes); position += 1) files.type(rowAt(classes, position), plan, options, output);
    const sites = externals(program);
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        if (site.intrinsic) continue;
        const found = files.site(site, plan, output);
        if (found !== null) files.supply(found, position, options);
    }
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
            this.modules = documentOf(project, folder, runtime());
        } catch (error) {
            this.failure = error.message;
        }
    }

    // The module of the native file at a path.
    module(path: string): borrow<DocModule | null, this> {
        const wanted = this.inside(path);
        for (const module of this.modules) if (module.path.split(".").slice(1).join(".") === wanted) return module;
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
    // The ids that have a link, and the sentences that were written.
    private known: Set<string>;

    constructor() {
        this.packages = new Map<string, NativePackage>();
        this.known = new Set<string>();
    }

    // Finds the module of a native file, or writes what is wrong with it.
    private find(this: mut<Natives>, site: ExternalType | ExternalSite, name: string, plan: Plan, output: mut<Output>): string | null {
        const instance = site.instance;
        const source = site.source;
        const start = site.start;
        const native = plan.native(instance, source);
        if (native === null) return null;
        const path = fileOf(native);
        if (!existsSync(path)) return this.refuse(instance, source, start, `There is no native file ${shown(native)} for ${name}.`, output);
        if (!this.packages.has(instance)) {
            const own = instance.split(".").join("_").split("/").join("_");
            output.link(`tsonic_native/${own}`, instance);
            this.packages.set(instance, new NativePackage(plan.nativeFolder(instance), `tsonic_native.${own}`, plan.folder));
        }
        const files: borrow<NativePackage> = this.packages[instance];
        const failure = files.failure;
        if (failure !== null) return this.refuse(instance, source, start, `Mojo cannot read the native files of this package. ${failure}`, output);
        return path;
    }

    private missing(this: mut<Natives>, site: ExternalType | ExternalSite, path: string, output: mut<Output>): null {
        const message = `The folder of ${shown(path)} is no package of Mojo. It needs a file __init__.mojo, which can be empty.`;
        return this.refuse(site.instance, site.source, site.start, message, output);
    }

    private refuse(this: mut<Natives>, instance: string, source: string, start: uint32, sentence: string, output: mut<Output>): null {
        if (this.known.add(sentence)) output.refuseAt(instance, source, start, code, sentence);
        return null;
    }

    type(this: mut<Natives>, row: ExternalType, plan: Plan, options: mut<MojoOptions>, output: mut<Output>): void {
        const path = this.find(row, row.name, plan, output);
        if (path === null) return;
        const module = this.packages[row.instance].module(path);
        if (module === null) {
            this.missing(row, path, output);
            return;
        }
        const struct = structOf(module, row.name);
        if (struct === null) {
            this.refuse(row.instance, row.source, row.start, `The native file ${shown(path)} has no struct ${row.name}.`, output);
            return;
        }
        if (row.identity && !has(struct.traits, "Identifiable")) {
            this.refuse(row.instance, row.source, row.start, `The handle ${row.name} with identity needs Identifiable in Mojo.`, output);
            return;
        }
        if (struct.parameters.count !== row.parameters) {
            this.refuse(row.instance, row.source, row.start, `The native struct ${row.name} needs ${row.parameters} type parameters.`, output);
            return;
        }
        for (let i: uint32 = 0; i < rowCount(row.fields); i += 1) {
            const field = rowAt(row.fields, i);
            const problem = fieldProblem(struct, row.receiver, field.name, field.type);
            if (problem !== null) {
                this.refuse(row.instance, row.source, field.start, problem, output);
                return;
            }
        }
        for (let i: uint32 = 0; i < row.parameters; i += 1) {
            for (const trait of struct.parameters[i].bound.split(" & ")) linkBound(options, row.id, i, trait);
        }
        for (const trait of struct.traits) linkTrait(options, row.id, trait);
        linkClass(options, row.id, this.packages[row.instance].path(path), row.name);
    }

    site(this: mut<Natives>, row: ExternalSite, plan: Plan, output: mut<Output>): NativeLink | null {
        const path = this.find(row, row.declaringClass ?? row.name, plan, output);
        if (path === null) return null;
        const files: borrow<NativePackage> = this.packages[row.instance];
        const module: borrow<DocModule | null> = files.module(path);
        if (module === null) return this.missing(row, path, output);
        const found = implement(declarationOf(row), module, files.path(path));
        if (is<NativeLink>(found)) return move(found);
        return this.refuse(row.instance, row.source, row.start, `The native file ${shown(path)} ${found}.`, output);
    }

    supply(this: mut<Natives>, found: NativeLink, position: uint32, options: mut<MojoOptions>): void {
        if (this.known.add(found.id)) supply(options, found);
        for (const requirement of found.required) {
            let path = createList<uint32>();
            for (const index of requirement.path) appendRow(path, index);
            for (const trait of requirement.bound.split(" & ")) linkParameter(options, position, requirement.input, path, trait);
            if (requirement.explicit !== null) linkExplicit(options, position, requirement.explicit);
        }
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
    return new Declaration(member, row.method, row.fails, move(inputs), move(result));
}
