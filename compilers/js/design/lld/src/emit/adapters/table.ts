import { design } from "../../../design.js";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { mut } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import type { Link } from "../frame/link.js";

/** [lld] Declare the selected delivery’s ordinary constant table of free functions. */
export function writeView(link: mut<Link>, program: Program, layout: Layout, id: DeliveryId): void {
    design();
}
