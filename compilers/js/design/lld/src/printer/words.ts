import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";
import { type mut, type uint32 } from "@platform/core";
import type { Writer } from "./writer.js";

export function memberName(text: string): boolean {
    design();
}

/** [lld] Ordinary keywords and literal names. Strict and module-only words are covered by labelEscape. */
function keyword(text: string): string | null {
    design();
}

/** [lld] Fixed output spelling of a strict module binding, or null if the source spelling is legal. */
export function escaped(text: string): string | null {
    design();
}

export function bindingName(text: string): boolean {
    design();
}

/** [lld] LabelIdentifier permits eval and arguments. All other module restrictions are the same. */
export function labelEscape(text: string): string | null {
    design();
}

/** [lld] TypeScript type names add primitive types, operators, and the global namespace name. */
export function aliasEscape(text: string): string | null {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}

export function deprecation(out: mut<Writer>, name: string | null, message: string): void {
    design();
}

/** [lld] Write unmapped comments with native delimiters and indentation, escaping embedded terminators and line separators. */
export function comments(out: mut<Writer>, tree: Tree, place: uint32, position: uint32, inline: boolean): void {
    design();
}
