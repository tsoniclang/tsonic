import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { FloatLiteral, IntegerLiteral, WideLiteral } from "../tree/literal.js";

export function integerStrength(value: IntegerLiteral): uint32 {
    design();
}

export function wideStrength(value: WideLiteral): uint32 {
    design();
}

export function floatStrength(value: FloatLiteral): uint32 {
    design();
}

export function wideText(value: WideLiteral): string {
    design();
}

export function floatText(value: FloatLiteral): string {
    design();
}
