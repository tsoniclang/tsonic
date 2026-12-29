import { design } from "../../design.js";
import { type List } from "@platform/list";
import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import type { OutputModules } from "../selection/modules.js";
import { JavaScriptFile } from "./files.js";
import type { JavaScriptExport } from "./manifest.js";

export function declarations(
    program: Program,
    layout: Layout,
    modules: OutputModules,
    selection: Selection,
    rows: List<JavaScriptExport>,
): List<JavaScriptFile> {
    design();
}
