import { image } from "./images";
import type { Selection } from "@program/targets/selection/selection";
import { projectCode, projectIssue } from "./setup";
import { FieldChecks } from "./fields";
import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalKey } from "@core/storage/key";
import type { Module } from "@program/rows/boundary";
import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { Plan } from "@command/project/plan";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { rowAt, rowCount } from "@platform/list";
import type { Library } from "../libraries/describe";
import { tupleFields } from "../libraries/forms";
import type { Item, Link } from "../libraries/links";
import { className } from "../src/layout/platform";
import { qualified, sourceMember, supply, Supplier, type OutputNames } from "../src/selection/names";
import type { CSharpSelection } from "../src/selection/modules";

function describe(row: Item, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (row.type) {
        names.declarations.set(row.id, row.link.owner);
        return;
    }
    if (row.link.sites !== 0 || !known.add(row.id)) return;
    names.suppliers.add(assemblySupplier(row, row.id));
}

export function assemblySupplier(row: Item, id: string): Supplier {
    const link: borrow<Link> = row.link;
    const property = link.access === "read" || link.access === "write";
    const array = link.result.startsWith("array:");
    const create = link.name === ".ctor";
    const member = property ? row.name : link.name;
    const name = create ? "" : qualified(member);
    const supported = name !== null && (array || create || link.access === "base" || link.method !== 0 || link.field !== 0);
    let supplier = new Supplier(id, name ?? "", link.assembly, link.signature, supported);
    supplier.instance = link.instance;
    supplier.exclusive = link.exclusive;
    if (link.result.startsWith("tuple(") && link.outputs.count === 0) supplier.tuple = tupleFields();
    supplier.owner = link.owner;
    supplier.omitted = link.defaults;
    supplier.access = link.access === "enum" ? "enum" : array ? link.result : create ? "constructor" : link.access;
    supplier.resultForm = link.result;
    if (link.instance) supplier.forms.add("");
    for (const output of link.outputs) supplier.outputs.add(output);
    for (let i: uint32 = 0; i < link.conversions.count; i += 1) {
        const form = link.conversions[i];
        if (form.startsWith("out:")) supplier.positions.add(i);
        else supplier.forms.add(form);
        if (form.startsWith("params:")) supplier.expansion = form.split(":")[1];
    }
    return move(supplier);
}

export function metadata(modules: Library[], names: mut<OutputNames>): void {
    let known = new Set<string>();
    for (const module of modules) {
        for (const row of module.items) describe(row, names, known);
        for (const row of module.references) describe(row, names, known);
    }
}

export class NativeFiles {
    readonly plan: borrow<Plan, plan>;
    readonly selection: borrow<CSharpSelection, selection>;
    readonly identity: string;
    constructor(plan: Plan, selection: CSharpSelection, identity: string) {
        this.plan = plan;
        this.selection = selection;
        this.identity = identity;
    }

    collectTypes(program: Program, providers: mut<Providers>, names: mut<OutputNames>, output: mut<Output>, checks: mut<FieldChecks>): boolean {
        const selected: borrow<Selection> = this.selection.selected;
        // Selection includes signature types, their contents, and types used only by a body.
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const need = rowAt(selected.demand, i);
            const type = need.subject;
            if (need.reason !== "Type" || !is<Id<TypeRow>>(type)) continue;
            const row: borrow<ClassLayout | null> = program.classLayout(type);
            if (row === null) continue;
            const external = row.form.external;
            if (row.form.runtime !== null || external === null || names.declarations.has(external)) continue;
            checks.types.add(type);
            const id = program.site(row.origin).module;
            if (names.owners.has(id.position)) continue;
            try {
                const bound = bindFile(this, providers, program.module(id), row.name, output);
                if (bound === null) return false;
                checks.file(bound.path, bound.space, siteOf(program, row.origin));
                names.owners.set(id.position, bound.owner);
            } catch (error) {
                const at = siteOf(program, row.origin);
                output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
                return false;
            }
        }
        return true;
    }
}

class SourceFile implements ImplicitlyCopyable {
    readonly owner: string;
    readonly path: string;
    readonly space: string;
    constructor(owner: string, path: string, space: string) { this.owner = owner; this.path = path; this.space = space; }
}

function bindFile(files: NativeFiles, providers: mut<Providers>, module: Module, member: string, output: mut<Output>): SourceFile | null {
    const plan: borrow<Plan> = files.plan;
    const path = plan.native(module.packageInstance, module.name);
    if (path === null || !isFile(path)) throw new Error(`Missing native source ${path ?? module.name} for ${member}. Add the matching native source beside its declaration.`);
    const space = module.packageInstance !== "project" ? providers.use(plan.folder, path, output) :
        plan.entries.count === 0 ? "" : providers.checkNamespace(path, files.identity);
    if (space === null) return null;
    const stem = module.name.slice(module.name.start, module.name.findLast(".ts") ?? module.name.end);
    const bound = providers.sources.bind(space, className(stem), path, member);
    output.uses(path);
    return new SourceFile("global::" + (space.isEmpty ? "" : space + ".") + bound.owner, path, space);
}

export function local(program: Program, files: NativeFiles, providers: mut<Providers>, names: mut<OutputNames>, output: mut<Output>): FieldChecks | null {
    let checks = new FieldChecks();
    const selected: borrow<Selection> = files.selection.selected;
    const plan: borrow<Plan> = files.plan;
    let known = new Set<string>();
    let images = new Map<string, string>();
    let hasExternal = false;
    for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
        const need = rowAt(selected.demand, i);
        const key = need.subject;
        if (need.reason !== "External" || !is<Id<ExternalKey>>(key)) continue;
        const row = program.external(key);
        if (row.rules.effects.runtime !== null || row.rules.effects.foreignModule !== null) continue;
        const foreign = row.rules.effects.foreign;
        if (foreign !== null) {
            try {
                const instance = program.module(row.module).packageInstance;
                const name = image(instance, foreign, images, output);
                if (name === null) return null;
                names.images.set(key.position, name);
            } catch (error) {
                const at = siteOf(program, need.origin);
                output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
                return null;
            }
            continue;
        }
        hasExternal = true;
        const owner = row.application.owner;
        if (!row.rules.described && owner !== null) checks.named.add(owner.position);
        if (row.rules.described || !known.add(row.rules.id)) continue;
        const at = siteOf(program, need.origin);
        try {
            const module = program.module(row.module);
            const member = sourceMember(program, row, row.name);
            const bound = bindFile(files, providers, module, member, output);
            if (bound === null) return null;
            supply(names, row, bound.owner, bound.path, member);
            checks.file(bound.path, bound.space, siteOf(program, row.origin));
        } catch (error) {
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
            return null;
        }
    }
    if (!files.collectTypes(program, providers, names, output, checks)) return null;
    if (providers.parts.count > 1 || hasExternal) {
        try { providers.dependencies(); }
        catch (error) { output.refuse(projectCode(error.message), projectIssue(error.message)); return null; }
    }
    checks.include(providers, plan.output, output);
    return move(checks);
}
