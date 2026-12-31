import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Writer } from "./writer.js";

/** [lld] Whether Mojo reads this word before a name of an input as its convention, also in backticks: `deinit`, `imm`, `mut`, `out` and `read`. The printer then writes the convention `imm` before a read input. */
export function conventionWord(text: string): boolean {
    design();
}

export function plain(text: string): boolean {
    design();
}

export function identifier(out: mut<Writer>, text: string): void {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}
