import { compileClient } from "../build.mjs";

const api = await compileClient("test/program/typing/computed.tsonic.ts", { roots: ["src/index.ts"] });

// Checks texts as `code` would do it. `files` has `entry.ts` with the declarations that say what a text gets.
export function checkTexts(files, ...texts) {
    const project = api.createProject(false);
    api.limitSource(project, 20, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    for (const [path, text] of Object.entries(typeof files === "string" ? { "entry.ts": files } : files)) {
        api.addModule(project, "app", path, Buffer.from(text));
    }
    api.addRoot(project, "app", "entry.ts");
    const list = api.noTexts();
    for (const text of texts) api.addText(list, text);
    const result = api.checkTexts(project, list);
    const found = [];
    for (let i = 0; i < api.findings(result); i += 1) {
        const number = api.text(result, i);
        const span = [api.start(result, i), api.end(result, i)];
        found.push([api.code(result, i), number === null ? null : texts[number - 1].slice(...span)]);
    }
    return { found, stopped: api.stopped(result), instances: api.instances(result) };
}
