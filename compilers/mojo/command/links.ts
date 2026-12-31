// Explicit reader links and selected foreign archives. Selection checks the links.
// Design: LLD 07 section 8.
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Plan } from "@command/project/plan";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { ExternalKey } from "@core/storage/key";
import { siteOf } from "@program/targets/refusal";
import { OutputOrder } from "../src/selection/exports";
import {
    linkBound,
    linkTrait,
    linkCallback,
    linkClass,
    linkExplicit,
    linkFunction,
    linkNeeds,
    linkParameter,
    linkValue,
} from "../src/index";
import { MojoOptions } from "../src/project/options";
import { DocStruct } from "../reader/document";
import { Reader } from "../reader/describe";
import { NativeLink } from "../reader/links";
import { Declaration, Expected, fieldProblem, implement, Member, structOf } from "../reader/native";
import { ExternalInput, ExternalSite, ExternalType } from "../src/selection/native";

const code = "MOJO_LINK";

function supply(options: mut<MojoOptions>, row: NativeLink, id: string): void {
    linkFunction(options, id, row.module, row.owner, row.name);
    for (const conversion of row.conversions) {
        linkValue(options, conversion);
    }
    for (const callback of row.callbacks) {
        linkCallback(options, callback.input, callback.module, callback.trait);
    }
    linkNeeds(options, row.raises);
    if (!row.boundary.isEmpty()) {
        options.links.boundary(row.boundary);
    }
}

// One declaration may have several applications with distinct result types.
function parameters(options: mut<MojoOptions>, found: NativeLink, position: uint32): void {
    for (const requirement of found.required) {
        let path = createList<uint32>();
        for (const index of requirement.path) {
            appendRow(path, index);
        }
        for (const trait of requirement.bound.split(" & ")) {
            linkParameter(options, position, requirement.input, path, trait);
        }
        if (requirement.explicit !== null) {
            linkExplicit(options, position, requirement.explicit);
        }
    }
}

function expected(input: ExternalInput): Expected {
    return new Expected(input.convention, input.type, input.callback, input.listOfCallbacks, input.projected);
}

function declaration(site: ExternalSite, row: NativeLink, executor: boolean): Declaration {
    let inputs: Expected[] = [];
    for (let i: uint32 = 0; i < rowCount(site.inputs); i += 1) {
        inputs.push(expected(rowAt(site.inputs, i)));
    }
    const member = new Member(site.id, row.owner, row.name);
    let result = new Declaration(member, site.method, site.fails, move(inputs), expected(site.result));
    if (executor) {
        result.inputs.push(new Expected("imm", "Executor", false, false, false));
    }
    result.rawSpan = site.rawSpan;
    for (let i: uint32 = 0; i < rowCount(site.providers); i += 1) {
        result.providers.push(rowAt(site.providers, i));
    }
    return move(result);
}

// Only a bound class promises a particular native representation.
// Direct imports already obtained their signatures from the same rows.
function classes(
    program: Program,
    order: OutputOrder,
    options: mut<MojoOptions>,
    reader: Reader,
    output: mut<Output>,
): void {
    let declarations = new Map<string, uint32>();
    for (let i: uint32 = 0; i < reader.handles.len(); i += 1) {
        const row = reader.handles[i];
        linkClass(options, row.id, row.module, row.name);
        if (row.binding !== null) {
            declarations.set(row.binding, i);
            if (row.binding !== row.id) {
                linkClass(options, row.binding, row.module, row.name);
            }
        }
    }
    let linked = new Set<string>();
    for (let i: uint32 = 0; i < order.types.count(); i += 1) {
        if (order.types.at(i) === 0) {
            continue;
        }
        const layout = program.classLayout(new Id<TypeRow>(i));
        if (layout === null) {
            continue;
        }
        const id = layout.form.external;
        if (id === null || !declarations.containsKey(id)) {
            continue;
        }
        const row = reader.handles[declarations[id]];
        const item = new ExternalType(program, options.links, id, layout);
        const struct: borrow<DocStruct | null> = structOf(reader.documents[row.module], row.name);
        if (struct === null) {
            output.refuseAt(item.instance, item.source, item.start, code, `${row.module} has no struct ${row.name}`);
            return;
        }
        const afterRead: uint32 = item.origins.reads ? item.parameters + 1 : item.parameters;
        const count: uint32 = item.origins.changes ? afterRead + 1 : afterRead;
        if (struct.parameters.len() !== count) {
            const reason = `${row.name} needs ${count} parameter(s) including origins, found ${struct.parameters.len()}`;
            output.refuseAt(item.instance, item.source, item.start, code, reason);
            return;
        }
        for (let j: uint32 = 0; j < count; j += 1) {
            const bound = struct.parameters[j].bound;
            const expected = j < item.parameters ? "" : j < afterRead ? "ImmOrigin" : "MutOrigin";
            if (expected === "" ? bound === "ImmOrigin" || bound === "MutOrigin" : bound !== expected) {
                const need = expected === "" ? "a type or value" : expected;
                const reason = `${row.name} parameter ${j + 1} needs ${need}, found ${bound}`;
                output.refuseAt(item.instance, item.source, item.start, code, reason);
                return;
            }
        }
        if (item.identity && !struct.identifiable) {
            output.refuseAt(item.instance, item.source, item.start, code, `${row.name} requires Identifiable`);
            return;
        }
        for (let j: uint32 = 0; j < rowCount(item.fields); j += 1) {
            const field = rowAt(item.fields, j);
            const problem = fieldProblem(struct, item.receiver, field.name, field.type);
            if (problem !== null) {
                output.refuseAt(item.instance, item.source, field.start, code, problem);
                return;
            }
        }
        if (linked.insert(id)) {
            for (const trait of struct.traits) {
                linkTrait(options, id, trait);
            }
            for (let j: uint32 = 0; j < item.parameters; j += 1) {
                for (const trait of struct.parameters[j].bound.split(" & ")) {
                    linkBound(options, id, j, trait);
                }
            }
        }
    }
}

export function supplied(
    program: Program,
    order: OutputOrder,
    options: mut<MojoOptions>,
    reader: Reader,
    output: mut<Output>,
): void {
    classes(program, order, options, reader, output);
    if (output.refusals.len() > 0) {
        return;
    }
    let index = new Map<string, uint32>();
    for (let i: uint32 = 0; i < reader.links.len(); i += 1) {
        const row: borrow<NativeLink> = reader.links[i];
        index.set(row.id, i);
        if (row.binding !== null) {
            index.set(row.binding, i);
        }
    }
    let linked = new Set<string>();
    for (let i: uint32 = 0; i < order.externals.count(); i += 1) {
        const key = order.externals.at(i);
        const external = program.external(key);
        const id = external.rules.id;
        if (!index.containsKey(id)) {
            continue;
        }
        const row: borrow<NativeLink> = reader.links[index[id]];
        if (row.binding === null || row.binding !== id) {
            if (linked.insert(id)) {
                supply(options, row, id);
            }
            parameters(options, row, key.position);
            continue;
        }
        const site = new ExternalSite(program, options.links, external);
        const contract = declaration(site, row, external.rules.effects.needsExecutor);
        const match = implement(contract, reader.documents[row.module], row);
        if (is<string>(match)) {
            const at = siteOf(program, rowAt(order.origins, i));
            output.refuseAt(at.instance, at.source, at.start, code, `${row.module} ${match}`);
            return;
        }
        if (linked.insert(id)) {
            supply(options, match, id);
        }
        parameters(options, match, key.position);
    }
}

export function link(
    program: Program,
    order: OutputOrder,
    plan: Plan,
    options: mut<MojoOptions>,
    output: mut<Output>,
): string[] {
    let archives: string[] = [];
    let included = new Set<string>();
    for (let i: uint32 = 0; i < order.providers.count(); i += 1) {
        const use = rowAt(order.selection.facts.demand, order.providers.at(i));
        const at = siteOf(program, use.origin);
        const key = use.subject;
        if (!is<Id<ExternalKey>>(key)) {
            continue;
        }
        const external = program.external(key);
        const foreign = external.rules.effects.foreign;
        if (foreign === null) {
            continue;
        }
        const linux = plan.linux;
        if (linux === null) {
            output.refuseAt(at.instance, at.source, at.start, code, "No archive target for this Mojo installation");
            return [];
        }
        const owner = program.module(external.module).packageInstance;
        const path = output.archive(owner, foreign.archive, linux ? "linux" : "macos", foreign.symbol);
        if (path === null) {
            return [];
        }
        options.links.archive(key);
        if (!included.contains(path)) {
            included.insert(path);
            archives.push(path);
        }
    }
    return move(archives);
}
