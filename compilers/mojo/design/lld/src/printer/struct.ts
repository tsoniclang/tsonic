import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type StructForm } from "../tree/item.js";
import type { TypePrinter } from "./types.js";

/** [lld] Print required origins first, in read then mutable order. Each additional arm origin defaults to the first read origin and therefore follows the required ones. */
export function structHead(text: mut<TypePrinter>, form: StructForm): void {
    design();
}
