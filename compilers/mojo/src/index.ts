import { invalidRange, is, isUint32, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { emitProject, type MojoEmission } from "./project/emission.js";
import { conversionOf, Needs, TypeBound, TypeLink } from "./selection/links.js";
import { type ExternalSite, externalSites, type ExternalType, externalTypes } from "./selection/native.js";
import { MojoOptions } from "./selection/options.js";

// For a caller in JavaScript: positions and texts, and objects that another function of this file returned.

export function createOptions(): MojoOptions {
    return new MojoOptions();
}

export function selectEntry(options: mut<MojoOptions>, entry: uint32): void {
    // Nothing after this file asks whether a position is an unsigned number of 32 bits.
    if (!isUint32(entry)) {
        invalidRange("Invalid position");
    }
    options.select(entry);
}

export function selectName(options: mut<MojoOptions>, root: uint32, name: string): void {
    if (!isUint32(root)) {
        invalidRange("Invalid module");
    }
    options.named(root, name);
}

// The functions and the classes without a body.
export function externals(program: Program): List<ExternalSite> {
    return externalSites(program);
}
export function externalClasses(program: Program): List<ExternalType> {
    return externalTypes(program);
}

// The function of Mojo behind the one with this id. The module is a path of names with points between them, and `owner` is empty or the
// struct of a method. Its conversions follow with `linkValue`, and what else it needs with `linkNeeds`.
export function linkFunction(options: mut<MojoOptions>, id: string, module: string, owner: string, name: string): void {
    options.links.add(id, module, owner === "" ? null : owner, name);
}

// The next conversion of the last function: one for each input, then one for the result.
export function linkValue(options: mut<MojoOptions>, conversion: string): void {
    options.links.convert(conversionOf(conversion));
}

// The native trait required by one input of the last function.
export function linkCallback(options: mut<MojoOptions>, input: uint32, module: string, trait: string): void {
    if (!isUint32(input)) {
        invalidRange("Invalid position");
    }
    options.links.callback(input, new TypeLink(module, trait));
}

// Whether the last function raises, whether it has the loop as an input, and the struct with its state, or an empty text.
export function linkNeeds(options: mut<MojoOptions>, raises: boolean, looped: boolean, state: string): void {
    options.links.needs(new Needs(raises, looped, state === "" ? null : state));
}

// A trait of the native struct itself.
export function linkTrait(options: mut<MojoOptions>, id: string, trait: string): void {
    options.links.trait(id, trait);
}

// One trait of a struct parameter, as the native file requires it.
export function linkBound(options: mut<MojoOptions>, id: string, position: uint32, trait: string): void {
    if (!isUint32(position)) {
        invalidRange("Invalid position");
    }
    appendRow(options.links.required, new TypeBound(id, position, trait, createList<uint32>()));
}

// A requirement on a type in a closed native signature. A path of zero steps denotes the whole input.
export function linkParameter(
    options: mut<MojoOptions>,
    site: uint32,
    input: uint32,
    path: List<uint32>,
    trait: string,
): void {
    if (!isUint32(site) || !isUint32(input)) {
        invalidRange("Invalid position");
    }
    let steps = createList<uint32>();
    for (let i: uint32 = 0; i < rowCount(path); i += 1) {
        const index = rowAt(path, i);
        if (!isUint32(index)) {
            invalidRange("Invalid position");
        }
        appendRow(steps, index);
    }
    appendRow(options.links.required, new TypeBound(site, input, trait, move(steps)));
}

// The last parameter bound also identifies the value to write at this position on the call.
export function linkExplicit(options: mut<MojoOptions>, site: uint32, ordinal: uint32): void {
    const count = rowCount(options.links.required);
    if (!isUint32(site) || !isUint32(ordinal) || count === 0) {
        invalidRange("Invalid explicit parameter");
    }
    const id = rowAt(options.links.required, count - 1).id;
    if (!is<uint32>(id) || id !== site) {
        invalidRange("Expected a parameter of the same site");
    }
    if (options.links.explicit.insert(site, ordinal, count - 1) !== null) {
        invalidRange("Repeated explicit parameter");
    }
}

// The struct of Mojo behind the class with this id.
export function linkClass(options: mut<MojoOptions>, id: string, module: string, name: string): void {
    options.links.type(id, new TypeLink(module, name));
}

export function emitMojo(program: Program, options: MojoOptions): MojoEmission {
    return emitProject(program, options);
}
