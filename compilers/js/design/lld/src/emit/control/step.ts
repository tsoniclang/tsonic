import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { Link } from "../frame/link.js";
import type { Source } from "../frame/source.js";
import { Written } from "./suspend.js";

export function stepFactory(link: mut<Link>, source: Source): Written | null {
    design();
}
