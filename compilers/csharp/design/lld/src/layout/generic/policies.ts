import { design } from "../../design.js";
import { type Routines } from "./routines.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";

export class Policies {
    members: uint32[];

    constructor(program: Program, selected: Selection, source: Definitions, routines: Routines) {
        design();
    }

    has(declaration: uint32, position: uint32): boolean {
        design();
    }

    bounds(declaration: uint32, position: uint32): uint32[] {
        design();
    }

    extra(type: uint32): uint32[] {
        design();
    }
}
