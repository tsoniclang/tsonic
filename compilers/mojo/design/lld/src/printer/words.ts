import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Writer } from "./writer.js";

export function plain(text: string): boolean {
    design();
}

export function identifier(out: mut<Writer>, text: string): void {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}
