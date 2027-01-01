/** [lld] Append static conformances as ordinary entries in the struct head. */
import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type StructForm } from "../tree/item.js";
import type { TypePrinter } from "./types.js";

/** [lld] After any type variables print required origins in read then mutable order. Each additional arm origin defaults to the first read origin. The caller supplies delimiters. */
export function originParameters(text: mut<TypePrinter>, form: StructForm): void {
    design();
}

/** [lld] Native conformances and associated declarations follow the parameter list. */
export function structHead(text: mut<TypePrinter>, form: StructForm): void {
    design();
}
