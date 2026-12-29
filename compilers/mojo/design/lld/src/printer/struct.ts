import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type StructForm } from "../tree/item.js";
import type { TypePrinter } from "./types.js";

export function structHead(text: mut<TypePrinter>, form: StructForm): void {
    design();
}
