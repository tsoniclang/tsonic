// Explicit reader links and selected foreign archives. Selection checks the links.
// Design: LLD 07 section 8.
import { appendRow, createList, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Plan } from "@command/project/plan";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { siteOf } from "@program/targets/refusal";
import { OutputOrder } from "../src/selection/exports";
import { linkCallback, linkClass, linkExplicit, linkFunction, linkNeeds, linkParameter, linkValue } from "../src/index";
import { MojoOptions } from "../src/project/options";
import { Reader } from "../reader/describe";
import { HandleLink, NativeLink } from "../reader/links";

const code = "MOJO_LINK";

function handle(options: mut<MojoOptions>, row: HandleLink, id: string): void {
    linkClass(options, id, row.module, row.name);
    if (row.phantom) {
        options.links.unstored(id);
    }
}

function supply(options: mut<MojoOptions>, row: NativeLink, id: string): void {
    linkFunction(options, id, row.module, row.owner, row.name);
    for (const conversion of row.conversions) {
        linkValue(options, conversion);
    }
    for (const callback of row.callbacks) {
        linkCallback(options, callback.input, callback.module, callback.trait);
    }
    linkNeeds(options, row.raises, row.looped, row.state);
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

export function supplied(program: Program, order: OutputOrder, options: mut<MojoOptions>, reader: Reader): void {
    for (const row of reader.handles) {
        handle(options, row, row.id);
        if (row.binding !== null) {
            handle(options, row, row.binding);
        }
    }
    let needed = new Map<string, uint32>();
    for (let i: uint32 = 0; i < reader.links.len(); i += 1) {
        const row: borrow<NativeLink> = reader.links[i];
        supply(options, row, row.id);
        if (row.binding !== null) {
            supply(options, row, row.binding);
        }
        if (row.required.len() > 0) {
            needed.set(row.id, i);
            if (row.binding !== null) {
                needed.set(row.binding, i);
            }
        }
    }
    if (needed.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i < order.externals.count(); i += 1) {
        const key = order.externals.at(i);
        const id = program.external(key).rules.id;
        if (needed.containsKey(id)) {
            parameters(options, reader.links[needed[id]], key.position);
        }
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
        const use = rowAt(order.selection.demand, order.providers.at(i));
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
