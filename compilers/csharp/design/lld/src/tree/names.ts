import { design } from "../../design.js";

/** [lld] Take the names of the runtime types, which generated code writes without a namespace, before the classes of the program get theirs, so that user types such as Fault and Ref receive distinct names even when their runtime files are selected later. The architecture test compares the names with the declarations in the runtime folder. */
export function reserveRuntime(taken: mut<Set<string>>): void {
    design();
}
