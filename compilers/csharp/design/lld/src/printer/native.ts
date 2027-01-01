import { design } from "../../design.js";
import type { Symbols } from "./types.js";
import { type Adapter, Transport } from "../tree/binding.js";

/** [lld] Select the conversion by its closed transport, then resolve runtime receiver names in the use file. */
export function converted(symbols: Symbols, input: Transport, name: string): string {
    design();
}

/** [lld] Apply the return conversion using the same file scope as the call, including nested runtime operations. */
export function returned(symbols: Symbols, output: Transport, call: string): string {
    design();
}

/** [lld] Print the adapter of a native function. Keep an instance receiver with ref mode in its original parameter during preparation, invocation and unwinding. For a field address emit return ref with the actual receiver call. Never construct a loan inside this adapter. An input that the native side keeps is taken from the caller and stays open after the call, also when its executor comes from the receiver. Any other callback is closed when the call returns. An immediate Fresh callback passes the current executor to its dispatch exactly when that dispatch requires one. A bounded receiver adapter accepts an optional managed launch method. Only the dedicated worker takes the job into that method. Plain dispatch borrows the job without an executor argument. Rejection ends the unclaimed job. */
export function adapter(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    design();
}
