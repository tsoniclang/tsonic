import { checkProject } from "@tsoniclang/tsts";
import { prepareProject, type InvalidRequest, type SourceProject } from "./project/request.js";
import { sourceOutcome, type SourceOutcome } from "./project/outcome.js";

export type CheckResult = InvalidRequest | SourceOutcome;

export function checkSource(project: SourceProject): CheckResult {
    const prepared = prepareProject(project);
    if (prepared.kind === "invalid-request") return prepared;

    return sourceOutcome(checkProject(prepared.options));
}
