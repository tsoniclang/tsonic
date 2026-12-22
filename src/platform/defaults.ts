import type { ModuleKey, ProjectLimits } from "../model/project.js";
import type { ExternalModule } from "../project/contracts.js";
import { type ModuleMapping, type ProjectRoot, SourceInput as Input, SourceProject as Project } from "../project/input-data.js";
import type { InputBytes, InputList } from "./input.js";

// JavaScript callers may omit the last argument. The shared records own
// every field and all admission checks.
export class SourceInput extends Input {
    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: InputBytes,
        external: ExternalModule | null = null) {
        super(key, logicalPath, diagnosticPath, utf8, external);
    }
}

export class SourceProject extends Project {
    constructor(root: ProjectRoot, inputs: InputList<SourceInput>, mappings: InputList<ModuleMapping>,
        limits: ProjectLimits, prelude: boolean = true) {
        super(root, inputs, mappings, limits, prelude);
    }
}
