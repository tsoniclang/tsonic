import { design } from "../design.js";
import type { References } from "./describe";
import type { CSharpProject } from "../src/project/emission";

export function manifestText(project: CSharpProject, refs: References, program: string): string {
    design();
}
