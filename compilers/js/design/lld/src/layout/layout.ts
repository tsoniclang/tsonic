import { design } from "../../design.js";
import { type borrow, type origins } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { Classes } from "./classes.js";
import { FixedTypes } from "./fixed.js";
import { Shapes } from "./model/shape.js";
import { Suppliers } from "./suppliers.js";
import { Tags } from "./model/union.js";

export class Layout {
    readonly test: boolean;
    readonly selection: borrow<Selection, selection>;
    readonly shapes: Shapes;
    readonly tags: Tags;
    readonly classes: Classes;
    readonly fixed: FixedTypes;
    readonly outside: borrow<Outside, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly suppliers: Suppliers;
    readonly worker: boolean;

    /** [lld] Choose layout from closed types and selection.facts. Use Facts.contents.hasRestrictedField and hasExplicitHook for owned containment. Per-binding storage remains on the selected binding. */
    constructor(program: Program, selection: Selection, worker: boolean, test: boolean) {
        design();
    }
}
