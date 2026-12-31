import type { Symbols } from "./types.js";
import { design } from "../../design.js";
import type { Tree } from "../tree/tree.js";

/** [lld] Print the managed owner of each callback. An Entry gets its executor from the receiver, a Callback from the caller or not at all. Both take the binding and whether they own it: a kept callback owns the binding that the caller has given away, and a callback for one call only looks at it. Collect dispatch IDs for fresh and scoped jobs while processing the adapter inputs. A Job of a fresh input runs once on another thread and hands its callable to the body, so it has no thread check, no count and no release (HLD 05a §2). */
export function callbacks(symbols: Symbols, groups: mut<string[][]>, tree: Tree, workers: mut<Set<uint32>>): void {
    design();
}
