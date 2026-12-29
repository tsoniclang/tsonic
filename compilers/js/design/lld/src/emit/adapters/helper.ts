import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Link } from "../frame/link.js";

export function writeHelpers(link: mut<Link>, program: Program, layout: Layout): void {
    design();
}
