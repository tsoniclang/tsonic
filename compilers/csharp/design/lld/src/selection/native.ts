import { design } from "../../design.js";
import { type Mismatch } from "./assembly.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";

/** [lld] Select the stored generic handle first by its owner. Match all parameters and the return against that closed storage signature, including stored records, before any general product conversion. A mismatch for this owner is final. For a field returned by ref from a copyable handle, pass the receiver value. Its variable is not the origin of the returned reference. Use the product matcher for ordinary records and synchronous nonretained read inputs to native spans. Match a character span independently of byte-list inputs. Require no result loan from the input and validate the complete native signature. Keep ordinary CLR calls on the CLR matcher. */
export function plainAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    design();
}
