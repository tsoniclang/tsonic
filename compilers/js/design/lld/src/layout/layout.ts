import { design } from "../../design.js";
import { type borrow, type origins } from "@platform/core";
import { storage, type StorageUses } from "@program/targets/selection/storage";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/control/select";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { Classes } from "./classes.js";
import { FixedTypes } from "./fixed.js";
import { Shapes } from "./model/shape.js";
import { Tags } from "./model/union.js";

export class Layout {
    readonly test: boolean;
    readonly selection: borrow<Selection, selection>;
    readonly shapes: Shapes;
    readonly tags: Tags;
    readonly storage: StorageUses;
    readonly classes: Classes;
    readonly fixed: FixedTypes;
    readonly outside: borrow<Outside, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly worker: boolean;

    /** [lld] Choose layout from closed types and selection.facts. Reuse its storage, containment, executor and loan decisions for the whole project. */
    constructor(program: Program, selection: Selection, worker: boolean, test: boolean) {
        design();
    }
}
