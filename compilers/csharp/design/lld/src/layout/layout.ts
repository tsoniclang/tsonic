import { design } from "../../design.js";
import { type Shapes } from "./size.js";
import type { Program } from "@program/rows/program";
import { Frames } from "@program/targets/control/frames";
import { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";

export class Layout {
    readonly shapes: borrow<Shapes, shapes>;
    readonly frames: Frames;
    readonly releasing: Releasing;
    readonly sourceRoot: string;
    readonly test: boolean;
    boxes: Set<uint32>;
    containers: Set<uint32>;
    policies: Set<uint32>;
    structs: TypeId[];
    widths: Set<uint32>;
    rawAddress: boolean;

    constructor(shapes: Shapes, test: boolean, sourceRoot: string) {
        design();
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        design();
    }

    worker(this: mut<Layout>, program: Program, payload: TypeId, pooled: boolean): Type | null {
        design();
    }
}
