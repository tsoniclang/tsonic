import { addModule, addRoot, checkSource, createProject, limitAnalysis, limitEvaluation, limitSource } from "@index";
import type { InputBytes } from "@platform/input";
import type { Check } from "@public/check";
import { move, type owned } from "tsonic/core";

export function check(entry: owned<InputBytes>, dependency: owned<InputBytes | null>, application: boolean): Check {
    let project = createProject(application);
    limitSource(project, 2, 10000000, 1000000, 1000);
    limitAnalysis(project, 128, 100000000, 1000);
    limitEvaluation(project, 10000, 128, 100000);
    addModule(project, "app", "entry.ts", move(entry));
    if (dependency !== null) {
        addModule(project, "app", "math.ts", move(dependency));
    }
    addRoot(project, "app", "entry.ts");
    return checkSource(project);
}
