import type { Spelling } from "./spelling.js";
import { design } from "../../design.js";
import type { TextIndex } from "@base/text/text-index";
import { type mut } from "@platform/core";

/** [lld] Map the logical components supplied by selection into Mojo modules. */
export function pathOf(path: string, spelling: Spelling): string {
    design();
}

export function folders(known: mut<TextIndex>, path: string): void {
    design();
}

export function filePath(path: string): string {
    design();
}
