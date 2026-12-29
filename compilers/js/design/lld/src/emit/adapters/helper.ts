import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import { type mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function same(layout: Layout, type: TypeId): boolean {
    design();
}

export function copierOf(link: mut<Link>, layout: Layout, type: TypeId): ExpressionId {
    design();
}

/** [lld] Copy independent data by field, preserving the selected arm. Native class layouts never require bypassing a constructor. */
export function copied(link: mut<Link>, layout: Layout, type: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function writeHelpers(link: mut<Link>, program: Program, layout: Layout): void {
    design();
}
