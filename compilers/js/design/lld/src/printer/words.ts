import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Writer } from "./writer.js";

export function memberName(text: string): boolean {
    design();
}

export function bindingName(text: string): boolean {
    design();
}

export function aliasName(text: string): boolean {
    design();
}

export function quote(out: mut<Writer>, text: string): void {
    design();
}

export function deprecation(out: mut<Writer>, name: string | null, message: string): void {
    design();
}
