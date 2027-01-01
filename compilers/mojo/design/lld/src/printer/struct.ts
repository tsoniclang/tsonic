/** [lld] Print the ordered names and bounds in the form, preserving the order of view origins around them. */
/** [lld] An associated type is a comptime requirement in the trait, and a comptime definition in the struct. Print each once before the other members. */
/** [lld] Append static conformances as ordinary entries in the struct head. */
import type { TypeParameter } from "../tree/type.js";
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
import type { Run } from "../tree/run.js";
import type { StructField } from "../tree/item.js";
export function associatedTypes(text: mut<TypePrinter>, entries: Run<StructField>, declaration: boolean): void {
    design();
}

/** [lld] where conforms_to(K, Deinitable) and … */
export function conforming(text: mut<TypePrinter>, trait: string, held: Run<TypeParameter>, member: boolean): void {
    design();
}
