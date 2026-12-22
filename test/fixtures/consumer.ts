import assert from "node:assert/strict";
import { checkSource, type CheckedProgram, EvaluationLimits, ModuleKey, type NodeRef, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "../reader/client.mjs";

export const good = "export function main(): void {}";
export const two = "function helper(): void {}\n" + good;
export const wrongResult = "export function main(): boolean {}";
export const evaluation = new EvaluationLimits(0xffff_ffff, 0xffff_ffff, 0xffff_ffff);
export const generous = new ProjectLimits(0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffff_ffff, 0xffff_ffff, evaluation);

export function root(): ModuleKey {
    return new ModuleKey("app", "entry");
}

export function source(text: string, key = root()): SourceInput {
    return new SourceInput(key, "entry.ts", "src/entry.ts", new TextEncoder().encode(text));
}

export function check(text: string, limits = generous) {
    return checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], limits));
}

export function observe(program: CheckedProgram) {
    const unit = program.source(program.root().module()).value();
    const child = (node: NodeRef, index: number) => unit.node(node).value().children().at(index);
    const use = (node: NodeRef) => {
        const contexts = program.contexts(node).value();
        assert.equal(contexts.count(), 1);
        return program.use(node, contexts.at(0)).value();
    };
    const item = (index: number) => child(unit.root(), index);
    return { unit, child, use, item };
}
