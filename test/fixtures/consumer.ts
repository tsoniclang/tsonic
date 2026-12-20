import { checkSource, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";

export const good = "export function main(): void {}";
export const two = "function helper(): void {}\n" + good;
export const wrongResult = "export function main(): boolean {}";
export const generous = new ProjectLimits(0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffff_ffff);

export function root(): ModuleKey {
    return new ModuleKey("app", "entry");
}

export function source(text: string, key = root()): SourceInput {
    return new SourceInput(key, "entry.ts", "src/entry.ts", new TextEncoder().encode(text));
}

export function check(text: string, limits = generous) {
    return checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], limits));
}
