import { design } from "../../design.js";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Representatives } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";

/** [lld] By number of an arrow: the arrow at the same place of the body that is written. Two bodies of one group that differ there are an error. */
export function writtenArrows(program: Program, selected: Selection, groups: Representatives): Uint32Vector {
    design();
}
