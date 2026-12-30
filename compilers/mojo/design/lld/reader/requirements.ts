import { design } from "../design.js";
import type { Library } from "@command/project/question";
import { Installation } from "./find";

export function requirements(libraries: Library[], installed: Installation, inputs: mut<string[]>): string | null {
    design();
}
