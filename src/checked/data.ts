import type { Bindings } from "../binding/scopes.js";
import type { Bodies } from "../check/operations.js";
import type { EntryId } from "../model/ids.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { References } from "./references.js";

export class ProgramData {
    readonly refs = new References();
    readonly syntax: Syntax;
    readonly bindings: Bindings;
    readonly headers: Headers;
    readonly bodies: Bodies;
    readonly selected: EntryId;

    constructor(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies, selected: EntryId) {
        this.syntax = syntax;
        this.bindings = bindings;
        this.headers = headers;
        this.bodies = bodies;
        this.selected = selected;
    }
}
