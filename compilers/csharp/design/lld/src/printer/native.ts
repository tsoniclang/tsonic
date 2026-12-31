import { design } from "../../design.js";
import type { Symbols } from "./types.js";
import { type Adapter, Transport } from "../tree/binding.js";

export function converted(input: Transport, name: string): string {
    design();
}

export function returned(output: Transport, call: string): string {
    design();
}

/** [lld] Print the adapter of a native function. An input that the native side keeps is taken from the caller and stays open after the call, also when its executor comes from the receiver. Any other callback is closed when the call returns. An immediate Fresh callback passes the current executor to its dispatch exactly when that dispatch requires one. A bounded worker dispatch with a widened executor parameter passes null in that position. Launch supplies the worker executor independently. */
export function adapter(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    design();
}
