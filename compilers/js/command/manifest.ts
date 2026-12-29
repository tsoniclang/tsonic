// The text of `manifest.json`, which tells a caller in JavaScript what the output has.
import { listed, quoted, texts } from "@command/output/json";
import { rowAt, rowCount } from "@platform/list";
import { JavaScriptProject } from "../src/project/emission";
import { JavaScriptBinding, JavaScriptExport } from "../src/project/manifest";

export function manifestText(project: JavaScriptProject, program: string): string {
    let exports: string[] = [];
    for (let position: uint32 = 0; position < rowCount(project.exports); position += 1) {
        const row: borrow<JavaScriptExport> = rowAt(project.exports, position);
        const path = row.types;
        const types = path === null ? "" : `, "types": ${quoted(path)}`;
        let receivers: string[] = [];
        for (let i: uint32 = 0; i < rowCount(row.takeBack); i += 1) {
            const receiver = rowAt(row.takeBack, i);
            receivers.push(
                `{ "entry": ${receiver.entry}, "parameter": ${receiver.parameter}, "path": ${texts(receiver.path)} }`,
            );
        }
        exports.push(
            `{ "module": ${quoted(row.module)}${types}, "name": ${quoted(row.name)}, "parameters": ${texts(row.parameters)}, "result": ${quoted(row.result)}, "takeBack": ${listed(receivers)} }`,
        );
    }
    let bindings: string[] = [];
    for (let position: uint32 = 0; position < rowCount(project.bindings); position += 1) {
        const row: borrow<JavaScriptBinding> = rowAt(project.bindings, position);
        bindings.push(
            `{ "id": ${quoted(row.id)}, "name": ${quoted(row.name)}, "specifier": ${quoted(row.specifier)} }`,
        );
    }
    const launcher = project.launcher;
    const start = launcher === null ? "null" : quoted(launcher);
    return `{
  "target": "js",
  "program": ${quoted(program)},
  "profile": ${quoted(project.profile)},
  "start": ${start},
  "exports": ${listed(exports)},
  "bindings": ${listed(bindings)}
}
`;
}
