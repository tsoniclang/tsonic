import { isFile } from "@command/package/sources";
import type { Output } from "@command/output/output";
import type { Plan } from "@command/project/plan";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { rowAt } from "@platform/list";
import type { Library } from "../libraries/describe";
import type { Item, Link } from "../libraries/links";
import { className } from "../libraries/native";
import { qualified, Supplier, type OutputNames } from "../src/selection/names";
import type { Selection } from "../src/selection/modules";

function describe(row: Item, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (row.type || row.link.sites !== 0 || !known.add(row.id)) return;
    const link: borrow<Link> = row.link;
    const property = link.access === "read" || link.access === "write";
    const name = qualified(link.owner + "." + (property ? row.name : link.name));
    const supported = name !== null && !link.instance && (link.method !== 0 || link.field !== 0) && link.defaults === 0 && link.outputs.count === 0;
    let supplier = new Supplier(row.id, "global::" + (name ?? ""), link.assembly, link.signature, supported);
    supplier.access = link.access;
    names.suppliers.add(supplier);
}

export function metadata(modules: Library[], names: mut<OutputNames>): void {
    let known = new Set<string>();
    for (const module of modules) {
        for (const row of module.items) describe(row, names, known);
        for (const row of module.references) describe(row, names, known);
    }
}

export function local(program: Program, selection: Selection, plan: Plan, names: mut<OutputNames>, output: mut<Output>): boolean {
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
        const stem = module.name.slice(module.name.start, module.name.findLast(".ts") ?? module.name.end);
        const owner = className(stem);
        const previous = names.reserve(module.packageInstance + "::" + owner, path);
        if (previous !== null) {
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", `${previous} and ${path} both supply ${owner}.`);
            return false;
        }
        const member = qualified(row.name);
        const target = "global::" + owner + "." + className(row.name);
        names.suppliers.add(new Supplier(row.rules.id, target, path, null, member !== null && !row.name.contains(".") && module.packageInstance === "project"));
        output.uses(path);
    }
    return true;
}
