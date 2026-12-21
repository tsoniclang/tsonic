import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/contexts.js";
import type { EntryId } from "../model/ids.js";
import type { Choice } from "../platform/choice.js";
import type { uint32 } from "../platform/core.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { References } from "./references.js";

export class ApplicationEntry {
    readonly module: uint32;
    readonly entry: EntryId;

    constructor(module: uint32, entry: EntryId) {
        this.module = module;
        this.entry = entry;
    }
}

export class ProgramData {
    readonly refs: References;
    readonly syntax: Syntax;
    readonly bindings: Bindings;
    readonly headers: Headers;
    readonly bodies: Bodies;
    readonly selected: Choice<ApplicationEntry, Uint32Vector>;

    constructor(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
        selected: Choice<ApplicationEntry, Uint32Vector>) {
        this.refs = new References();
        this.syntax = syntax;
        this.bindings = bindings;
        this.headers = headers;
        this.bodies = bodies;
        this.selected = selected;
    }
}
