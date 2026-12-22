import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/body-data.js";
import type { EntryId } from "../model/ids.js";
import type { Choice } from "../platform/choice.js";
import { move, type owned, type uint32 } from "../platform/core.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import { KindNames } from "./use-kinds.js";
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
    readonly names: KindNames;
    readonly bindings: Bindings;
    readonly headers: Headers;
    readonly bodies: Bodies;
    readonly selected: Choice<ApplicationEntry, Uint32Vector>;

    constructor(bindings: owned<Bindings>, headers: owned<Headers>, bodies: owned<Bodies>,
        selected: owned<Choice<ApplicationEntry, Uint32Vector>>) {
        this.refs = new References();
        this.names = new KindNames();
        this.bindings = move(bindings);
        this.headers = move(headers);
        this.bodies = move(bodies);
        this.selected = move(selected);
    }
}
