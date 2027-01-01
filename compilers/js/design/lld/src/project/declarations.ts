import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import type { OutputModules } from "../selection/modules.js";
import { JavaScriptFile } from "./files.js";
import type { JavaScriptExport } from "./manifest.js";

/** [lld] Spell the selected signature and resolve parameter names through its binding references. Keep the same public aliases as the manifest. */
export function declarations(
    program: Program,
    layout: Layout,
    modules: OutputModules,
    selection: Selection,
    rows: List<JavaScriptExport>,
): List<JavaScriptFile> {
    design();
}
