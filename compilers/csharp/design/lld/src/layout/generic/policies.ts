import { design } from "../../design.js";
import { BoundArgument } from "./contracts.js";
import { type Routines } from "./routines.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";

export class Policies {
    members: uint32[];

    constructor(program: Program, selected: Selection, source: Definitions, routines: Routines) {
        design();
    }

    needs(member: uint32, variable: uint32): boolean {
        design();
    }

    needed(member: uint32, variable: uint32): uint32[] {
        design();
    }

    neededWith(member: uint32, variable: uint32, asked: uint32): borrow<BoundArgument[] | null, this> {
        design();
    }

    passed(declaration: uint32, position: uint32, member: uint32): borrow<BoundArgument[] | null, this> {
        design();
    }

    supplies(type: uint32, member: uint32): borrow<BoundArgument[] | null, this> {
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

    shared(form: uint32): uint32[] {
        design();
    }
}
