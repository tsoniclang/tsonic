import { image } from "./images";
import type { Selection } from "@program/targets/publication/select";
import { projectCode, projectIssue } from "./setup";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { Providers } from "./providers";
import type { Output } from "@command/output/output";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { rowAt, rowCount } from "@platform/list";
import type { Library } from "../reader/describe";
import { tupleFields } from "../reader/forms";
import type { Item, Link } from "../reader/links";
import { qualified } from "../src/layout/platform";
import { Supplier, type OutputNames } from "../src/selection/names";
import type { CSharpSelection } from "../src/selection/modules";

function ownership(link: Link, id: string, names: mut<OutputNames>): void {
    if (link.result === "owner" || link.result === "value owner") {
        names.declarations.markDisposable(id, link.result === "value owner");
    }
}

function describe(row: Item, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (row.type) {
        names.declarations.set(row.id, row.link.owner);
        ownership(row.link, row.id, names);
        return;
    }
    if (row.link.sites !== 0 || !known.insert(row.id)) {
        return;
    }
    names.suppliers.push(assemblySupplier(row, row.id));
}

export function assemblySupplier(row: Item, id: string): Supplier {
    return supplied(row.link, row.name, id);
}

function supplied(link: Link, exported: string, id: string): Supplier {
    const property = link.access === "read" || link.access === "write";
    const array = link.result.startsWith("array:");
    const create = link.name === ".ctor";
    const member = property ? exported : link.name;
    const name = create ? "" : qualified(member);
    const supported = name !== null && (array || create || link.method !== 0 || link.field !== 0);
    let supplier = new Supplier(id, name ?? "", link.assembly, link.signature, supported);
    supplier.raw = link.raw;
    supplier.requiresUnsafe = link.requiresUnsafe;
    supplier.instance = link.instance;
    supplier.exclusive = link.exclusive;
    if (link.result.startsWith("tuple(") && link.outputs.len() === 0) {
        supplier.tuple = tupleFields();
    }
    supplier.owner = link.owner;
    supplier.omitted = link.defaults;
    supplier.access = link.access === "enum" ? "enum" : array ? link.result : create ? "constructor" : link.access;
    supplier.resultForm = link.result;
    if (link.instance) {
        supplier.forms.push("");
    }
    for (const output of link.outputs) {
        supplier.outputs.push(output);
    }
    for (let i: uint32 = 0; i < link.conversions.len(); i += 1) {
        const form = link.conversions[i];
        if (form.startsWith("out:")) {
            supplier.positions.push(i);
        } else {
            supplier.forms.push(form);
        }
        if (form.startsWith("params:")) {
            supplier.expansion = form.split(":")[1];
        }
    }
    return move(supplier);
}

function candidate(module: Library, projected: Map<string, uint32>, link: Link, name: string, id: string): Supplier {
    const index = projected.get(link.bindingId());
    let supplier =
        index === null || link.result === "GenericPointer"
            ? supplied(link, name, id)
            : assemblySupplier(module.items[index], id);
    supplier.raw = link.raw;
    supplier.requiresUnsafe = link.requiresUnsafe;
    return move(supplier);
}

// A method's typed offer can be absent, for example a borrowed generic
// field. In that case its physical metadata must still match the call.
function sourceBindings(module: Library, names: mut<OutputNames>, known: mut<Set<string>>): void {
    if (module.bindings.len() === 0) {
        return;
    }
    let projected = new Map<string, uint32>();
    for (let i: uint32 = 0; i < module.items.len(); i += 1) {
        const typed: borrow<Link> = module.items[i].link;
        if (typed.method !== 0 && typed.defaults === 0 && typed.access === "method" && !module.items[i].vectors) {
            projected.set(typed.bindingId(), i);
        }
    }
    for (const binding of module.bindings) {
        if (binding.owner === null) {
            names.declarations.set(binding.id, binding.link.owner);
            ownership(binding.link, binding.id, names);
            names.sourceStorage.set(binding.id, binding.link.unmanaged);
            for (const field of binding.fields) {
                names.sourceFields.set(binding.id + "\u0000" + field.key, field.value);
            }
        } else if (known.insert(binding.id)) {
            let supplier = candidate(module, projected, binding.link, binding.name, binding.id);
            for (const other of binding.alternatives) {
                supplier.alternatives.push(candidate(module, projected, other, binding.name, binding.id));
            }
            names.suppliers.push(move(supplier));
        }
    }
}

export function metadata(modules: Library[], names: mut<OutputNames>): void {
    let known = new Set<string>();
    for (const module of modules) {
        sourceBindings(module, names, known);
        for (const row of module.items) {
            describe(row, names, known);
        }
        for (const row of module.references) {
            describe(row, names, known);
        }
    }
}

export function local(
    program: Program,
    selection: CSharpSelection,
    providers: mut<Providers>,
    names: mut<OutputNames>,
    output: mut<Output>,
): boolean {
    const selected: borrow<Selection> = selection.selected;
    let images = new Map<string, string>();
    let hasExternal = false;
    let described = new Set<string>();
    for (const supplier of names.suppliers) {
        described.insert(supplier.id);
    }
    for (let i: uint32 = 0; i < rowCount(selected.facts.demand); i += 1) {
        const need = rowAt(selected.facts.demand, i);
        const key = need.subject;
        if (need.reason !== "External" || !is<Id<ExternalKey>>(key)) {
            continue;
        }
        const row = program.external(key);
        if (row.rules.effects.runtime !== null) {
            continue;
        }
        const foreign = row.rules.effects.foreign;
        if (foreign !== null) {
            try {
                const instance = program.module(row.module).packageInstance;
                const name = image(instance, foreign, images, output);
                if (name === null) {
                    return false;
                }
                names.images.set(key.position, name);
            } catch (error) {
                const at = siteOf(program, need.origin);
                output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", error.message);
                return false;
            }
            continue;
        }
        hasExternal = true;
        if (row.rules.described || described.contains(row.rules.id)) {
            continue;
        }
        const at = siteOf(program, need.origin);
        output.refuseAt(
            at.instance,
            at.source,
            at.start,
            "CSHARP_LINK",
            `No native binding for ${row.name}. Import the declaring .cs file explicitly.`,
        );
        return false;
    }
    if (providers.parts.len() > 1 || hasExternal) {
        try {
            providers.dependencies();
        } catch (error) {
            output.refuse(projectCode(error.message), projectIssue(error.message));
            return false;
        }
    }
    return true;
}
