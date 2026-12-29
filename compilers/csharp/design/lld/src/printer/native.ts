import { design } from "../../design.js";
import type { Symbols } from "./types.js";
import { type Adapter, Transport } from "../tree/binding.js";

export function converted(input: Transport, name: string): string {
    design();
}

export function returned(output: Transport, call: string): string {
    design();
}

export function adapter(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    design();
}
