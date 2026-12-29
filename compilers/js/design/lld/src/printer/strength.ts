import { design } from "../../design.js";
import { type uint32 } from "@platform/core";
import { Binary, type Expression } from "../tree/expression.js";

export function strength(row: Expression): uint32 {
    design();
}

export function leftStrength(parent: Binary, child: Expression): uint32 {
    design();
}

export function rightStrength(parent: Binary): uint32 {
    design();
}

export function objectStrength(child: Expression): uint32 {
    design();
}
