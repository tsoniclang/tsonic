import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { type Source } from "../frame/source.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import { type Frame } from "../frame/frame.js";

export function reachable(start: string): string {
    design();
}

export function presentLoan(frame: mut<Frame>, value: uint32): uint32 {
    design();
}

export function optionalForm(type: Type): boolean {
    design();
}

export function adapt(frame: mut<Frame>, value: uint32, wanted: Type): uint32 {
    design();
}

export function absent(frame: mut<Frame>, wanted: Type): uint32 {
    design();
}

export class Conversion implements ImplicitlyCopyable {
    readonly from: TypeId;
    readonly to: TypeId;

    constructor(from: TypeId, to: TypeId) {
        design();
    }
}

export function deliverOptional(
    frame: mut<Frame>,
    program: Program,
    types: Conversion,
    value: uint32,
    wanted: Type,
): uint32 | null {
    design();
}

export function lentChoice(source: Source, yes: Use, no: Use): boolean {
    design();
}
