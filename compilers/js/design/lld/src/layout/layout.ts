import { design } from "../../design.js";
import { type borrow, type origins } from "@platform/core";
import { storage, type StorageUses } from "@program/targets/selection/storage";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/selection/selection";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { ObjectInputs } from "./loans/forms.js";
import { Classes } from "./classes.js";
import { FixedTypes } from "./fixed.js";
import { Shapes } from "./model/shape.js";
import { Tags } from "./model/union.js";

export class Layout {
    readonly test: boolean;
    readonly selection: borrow<Selection, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly shapes: Shapes;
    readonly tags: Tags;
    readonly inputs: origins<ObjectInputs, selection>;
    readonly storage: StorageUses;
    readonly classes: Classes;
    readonly fixed: FixedTypes;
    readonly outside: borrow<Outside, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly worker: boolean;

    constructor(program: Program, selection: Selection, worker: boolean, test: boolean) {
        design();
    }
}
