import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Asking } from "./asking.js";

export class Limits {
    hooks: Set<uint32>;
    asking: Asking;

    constructor(program: Program, definitions: Definitions, asking: owned<Asking>) {
        design();
    }

    omits(declaration: uint32, position: uint32): boolean {
        design();
    }
}
