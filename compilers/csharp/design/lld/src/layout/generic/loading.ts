import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";

export class Limits {
    constructor(program: Program, definitions: Definitions, requirements: Requirements) {
        design();
    }

    omits(declaration: uint32, position: uint32): boolean {
        design();
    }
}
