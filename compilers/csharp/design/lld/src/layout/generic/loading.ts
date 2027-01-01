import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";

export class Limits {
    hooks: Set<uint32>;

    constructor(program: Program, definitions: Definitions) {
        design();
    }

    omits(declaration: uint32, position: uint32): boolean {
        design();
    }
}
