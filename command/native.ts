import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { Plan } from "@command/project/plan";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { rowAt } from "@platform/list";
import type { Library } from "../libraries/describe";
import { tupleFields } from "../libraries/forms";
import type { Item, Link } from "../libraries/links";
import { className } from "../src/layout/platform";
import { qualified, Supplier, type OutputNames } from "../src/selection/names";
import type { Selection } from "../src/selection/modules";

function describe(row: Item, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (row.type) {
        names.declarations.set(row.id, row.link.owner);
        return;
    }
    if (row.link.sites !== 0 || !known.add(row.id)) return;
    const link: borrow<Link> = row.link;
    const property = link.access === "read" || link.access === "write";
    const array = link.result.startsWith("array:");
    const create = link.name === ".ctor";
    const member = property ? row.name : link.name;
    const name = create ? "" : qualified(member);
    const supported = name !== null && (array || create || link.method !== 0 || link.field !== 0);
    let supplier = new Supplier(row.id, name ?? "", link.assembly, link.signature, supported);
    supplier.instance = link.instance;
    supplier.exclusive = link.exclusive;
    if (link.result.startsWith("tuple(") && link.outputs.count === 0) supplier.tuple = tupleFields();
    supplier.owner = link.owner;
    supplier.omitted = link.defaults;
    supplier.access = array ? link.result : create ? "constructor" : link.access;
    for (const output of link.outputs) supplier.outputs.add(output);
    for (let i: uint32 = 0; i < link.conversions.count; i += 1) {
        if (link.conversions[i].startsWith("out:")) supplier.positions.add(i);
    }
    names.suppliers.add(move(supplier));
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
    readonly selection: borrow<Selection, selection>;
    constructor(plan: Plan, selection: Selection) {
        this.plan = plan;
        this.selection = selection;
    }
}

export function local(program: Program, files: NativeFiles, providers: mut<Providers>, names: mut<OutputNames>, output: mut<Output>): boolean {
    const selection: borrow<Selection> = files.selection;
    const plan: borrow<Plan> = files.plan;
    let known = new Set<string>();
    for (let i: uint32 = 0; i < selection.reach.externals.count(); i += 1) {
        const row = program.rows.externals.at(selection.reach.externals.at(i));
        if (row.rules.described || !known.add(row.rules.id)) continue;
        const module = program.rows.modules.at(row.module);
        const path = plan.native(module.packageInstance, module.name);
        const at = siteOf(program, rowAt(selection.reach.origins, i));
        if (path === null || !isFile(path)) {
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", `Missing native source ${path ?? module.name} for ${row.name}.`);
            return false;
        }
        if (module.packageInstance !== "project") {
            try { providers.use(plan.folder, path, output); }
            catch (error) {
                output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
                return false;
            }
        }
        const stem = module.name.slice(module.name.start, module.name.findLast(".ts") ?? module.name.end);
        let owner = "";
        try {
            const bound = providers.sources.bind("global", className(stem), path, row.name);
            owner = bound.owner;
        } catch (error) {
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
            return false;
        }
        names.owners.set(row.module.position, owner);
        const member = qualified(row.name);
        const target = "global::" + owner + "." + className(row.name);
        names.suppliers.add(new Supplier(row.rules.id, target, path, null, member !== null && !row.name.contains(".")));
        output.uses(path);
    }
    return true;
}
