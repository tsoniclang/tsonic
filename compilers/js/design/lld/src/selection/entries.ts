import { design } from "../../design.js";
import { type List } from "@platform/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { Layout } from "../layout/layout.js";
import { ObjectShape } from "../layout/model/shape.js";

export function opaque(program: Program, layout: Layout, shape: ObjectShape): boolean {
    design();
}

class Receiver implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly parameter: uint32;
    readonly next: uint32;

    constructor(entry: uint32, parameter: uint32, next: uint32) {
        design();
    }
}

export class TakeBack {
    readonly entry: uint32;
    readonly parameter: uint32;
    readonly path: List<string>;

    constructor(receiver: Receiver, path: List<string>) {
        design();
    }
}

/** [lld] Use selected receiver bindings, result origins and closed contents to validate public ownership transfer. */
export class Receivers {
    constructor(program: Program, selection: Selection) {
        design();
    }

    check(layout: Layout, entry: Entry, rows: mut<List<TakeBack>>): Refusal | null {
        design();
    }
}
