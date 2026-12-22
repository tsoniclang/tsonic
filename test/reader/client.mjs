import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = JSON.parse(await readFile(".temp/reader.json","utf8"));
export const {
    Accepted, Rejected, Invalid, Limited, EvaluationLimits, ExternalModule, ExternalOperation, ExternalParameter,
    ModuleKey, ModuleMapping, ProjectLimits, ProjectRoot, SourceInput, SourceProject, checkSource, owners
} = await import(pathToFileURL(join(root,"views.mjs")));
