import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { appendRow, createList, rowAt, rowCount, type List } from "@platform/list";
import { type ExternalSite, type ExternalType, externalSites, externalTypes } from "./selection/native.js";
import { move, invalidRange, isUint32, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { emitProject, type RustEmission } from "./project/emission.js";
import { FieldName } from "./layout/class.js";
import { TypeBound } from "./selection/arguments.js";
import { validPath } from "./selection/links.js";
import { ReportSource } from "./selection/report.js";
import { RustOptions } from "./selection/options.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

export function createOptions(): RustOptions {
    return new RustOptions();
}

export function selectReport(options: mut<RustOptions>, instance: string, module: string, exported: string): void {
    options.report = new ReportSource(instance, module, exported);
}

export function selectEntry(options: mut<RustOptions>, entry: uint32): void {
    // Nothing after this file asks whether a position is an unsigned number of 32 bits.
    if (!isUint32(entry)) {
        invalidRange("Invalid position");
    }
    options.select(entry);
}

export function selectNamedEntry(options: mut<RustOptions>, root: uint32, name: string): void {
    if (!isUint32(root)) {
        invalidRange("Invalid root");
    }
    options.named(root, name);
}

export function emitRust(program: Program, options: RustOptions): RustEmission {
    return emitProject(program, options);
}

export function externals(program: Program): List<ExternalSite> {
    return externalSites(program);
}
export function externalClasses(program: Program): List<ExternalType> {
    return externalTypes(program);
}

export function linkLoop(options: mut<RustOptions>, site: uint32): void {
    if (!isUint32(site)) {
        invalidRange("Invalid external position");
    }
    appendRow(options.loops, site);
}

export function linkField(
    options: mut<RustOptions>,
    id: string,
    source: string,
    native: string,
    storage: string,
): void {
    appendRow(options.fields, new FieldName(id, source, native, storage));
}

export function linkClass(options: mut<RustOptions>, id: string, path: string): void {
    options.classes.begin(id, path);
    options.classes.finish("none", null, null, "");
}

export function linkFunction(options: mut<RustOptions>, id: string, path: string): void {
    options.links.begin(id, path);
}

export function linkApplication(options: mut<RustOptions>, program: Program, site: uint32, path: string): void {
    if (!isUint32(site) || site >= program.externals()) {
        invalidRange("Invalid external position");
    }
    options.links.bind(program.external(new Id<ExternalKey>(site)).rules.id, site, path);
}

export function linkValue(options: mut<RustOptions>, conversion: string): void {
    options.links.value(conversion);
}

export function linkCallback(options: mut<RustOptions>, input: uint32, bound: string): void {
    if (!isUint32(input)) {
        invalidRange("Invalid callback position");
    }
    options.links.callback(input, bound);
}

export function linkNeeds(
    options: mut<RustOptions>,
    error: string,
    completion: string | null,
    close: string | null,
    safety: string,
): void {
    options.links.finish(error, completion, close, safety);
}

export function linkMarker(options: mut<RustOptions>, id: string, path: string, derive: boolean): void {
    if (validPath(path)) {
        options.markers.add(id, path, derive);
    }
}

export function linkTrait(options: mut<RustOptions>, id: string, trait: string): void {
    options.bounds.trait(id, trait);
}

export function linkCloneOn(options: mut<RustOptions>, id: string, position: uint32): void {
    if (!isUint32(position)) {
        invalidRange("Invalid clone parameter");
    }
    appendRow(options.bounds.cloneOn, new TypeBound(id, position, "core::clone::Clone", createList<uint32>(), false));
}

export function linkBound(options: mut<RustOptions>, id: string, position: uint32, trait: string): void {
    if (!isUint32(position)) {
        invalidRange("Invalid class parameter");
    }
    appendRow(options.bounds.required, new TypeBound(id, position, trait, createList<uint32>(), false));
}

export function linkActual(options: mut<RustOptions>, site: uint32, position: uint32, trait: string): void {
    if (!isUint32(site) || !isUint32(position)) {
        invalidRange("Invalid function argument");
    }
    appendRow(options.bounds.required, new TypeBound(site, position, trait, createList<uint32>(), true));
}

export function linkParameter(
    options: mut<RustOptions>,
    site: uint32,
    input: uint32,
    path: List<uint32>,
    trait: string,
): void {
    if (!isUint32(site) || !isUint32(input)) {
        invalidRange("Invalid native parameter");
    }
    let steps = createList<uint32>();
    for (let i: uint32 = 0; i < rowCount(path); i += 1) {
        const index = rowAt(path, i);
        if (!isUint32(index)) {
            invalidRange("Invalid argument path");
        }
        appendRow(steps, index);
    }
    appendRow(options.bounds.required, new TypeBound(site, input, trait, move(steps), false));
}
