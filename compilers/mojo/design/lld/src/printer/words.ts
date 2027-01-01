/** [lld] Quote type_of as a reserved token in all identifier positions. Styling can produce this token from a source name. */
import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Writer } from "./writer.js";

/** [lld] Whether Mojo reads this word before a name of an input as its convention, also in backticks: `deinit`, `imm`, `mut`, `out` and `read`. The printer then writes the convention `imm` before a read input. */
export function conventionWord(text: string): boolean {
    design();
}

/** [lld] Use the fixed Mojo language and convention rules. A contextual convention remains an ordinary identifier outside its argument position. A separate input convention disambiguates it there. */
export function plain(text: string): boolean {
    design();
}

/** [lld] Preserve the allocated word and apply its fixed lexical escape everywhere it is spelled, including each module component, imported name, field and reference. There is no compiler query. */
export function identifier(out: mut<Writer>, text: string): void {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}
