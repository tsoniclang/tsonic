import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type mut, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import type { RuntimeFiles } from "../runtime/files.js";
import { InternalError } from "../selection/diagnostic.js";
import { type Links } from "../selection/links.js";
import { Tree } from "../tree/tree.js";

export function checkAttributes(program: Program, attributes: List<uint32>): Refusal | null {
    design();
}

/** [lld] Schedule each reached host definition once, including closures and generated methods. Reject unsupported device work at its selected site. Delegate all bodies to writeBody. */
export function emitModule(
    program: Program,
    layout: Layout,
    links: Links,
    file: uint32,
    runtime: mut<RuntimeFiles>,
): Tree | Refusal | InternalError {
    design();
}
