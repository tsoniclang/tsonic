import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { JavaScriptRequest } from "./request.js";

export function checkAsync(program: Program, layout: Layout, request: JavaScriptRequest): Refusal | null {
    design();
}
