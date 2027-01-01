/** [lld] A demanded generic body contributes the marks for its own parameters. Collect shared value uses in the body that consumes them. A selected method on a bare parameter with no written callee or requirement needs its concrete receiver. The same method on a written generic application keeps its arguments. Hand the completed marks to shared for propagation to callers. */
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Dependence } from "@program/targets/parameters/dependence";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32 } from "@platform/core";
import type { Generics } from "./generic.js";
import type { Layout } from "./layout.js";

/** [lld] Read open source forms beside the selected operations. Mark closed bodies and parameter positions on the locally created Needs. */
export function dependence(program: Program, layout: Layout, generics: Generics, source: Definitions): Dependence {
    design();
}

/** [lld] The class of a generic method, when it has one. */
export function genericOwner(program: Program, body: uint32): TypeId | null {
    design();
}
