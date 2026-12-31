import type { Source } from "./frame/source.js";
import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type origins, type mut, type uint32 } from "@platform/core";
import type { Layout } from "../layout/layout.js";
import type { RuntimeFiles } from "../runtime/files.js";
import { InternalError } from "../selection/diagnostic.js";
import { type Links } from "../selection/links.js";
import { Tree } from "../tree/tree.js";

export function checkAttributes(program: Program, attributes: List<uint32>): Refusal | null {
    design();
}

/** [lld] Schedule all selected host numbers, including hooks and generated instances. Record module references under the enclosing body number through all nested closure emission. Drain Link.nextClosure through writeBody and complete the corresponding native expressions before printing. Keep class notes on the class or the free constructor function, separate from constructor notes. Omit device-only definitions. */
export function emitModule(
    program: Program,
    layout: Layout,
    links: Links,
    file: uint32,
    runtime: mut<RuntimeFiles>,
): Tree | Refusal | InternalError {
    design();
}

/** [lld] Select one host body and attach its single GC cleanup projection before native writes begin. */
export function routineSource(program: Program, layout: Layout, number: uint32): origins<Source, program | layout> {
    design();
}
