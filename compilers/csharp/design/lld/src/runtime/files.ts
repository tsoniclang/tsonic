import { design } from "../../design.js";
import type { Runtime } from "../tree/catalog.js";

export function needsFault(used: Runtime): boolean {
    design();
}

/** [lld] Include storage/Ref.cs for a scoped read join. The ref struct contains one ref readonly field and captures a checked reference to the selected location without a managed owner. */
export function runtimeFiles(used: Runtime): string[] {
    design();
}
