import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";
import { type mut, type uint32 } from "@platform/core";
import type { Writer } from "./writer.js";

export function memberName(text: string): boolean {
    design();
}

/** [lld] Fixed output spelling of a strict module binding, or null if the source spelling is legal. */
export function escaped(text: string): string | null {
    design();
}

export function bindingName(text: string): boolean {
    design();
}

export function aliasName(text: string): boolean {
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
