import { readFileSync } from "node:fs";

const files = ["ast", "ast/types", "ast/functions", "ast/expressions"].map(file => {
    const url = new URL(`../../../libs/common/src/${file}.ts`, import.meta.url);
    return [file.replace("ast", "model") + ".ts", readFileSync(url, "utf8").replaceAll("./ast/", "./model/")];
});
files.push(["expose.ts", 'export * from "./model";']);

export const schemaBytes = files.reduce((total, [, text]) => total + Buffer.byteLength(text), 0);

export function addSchema(api, project, broken = false) {
    for (const [file, text] of files) {
        const source = broken ? text.replace("readonly hidden: boolean", "hidden: boolean") : text;
        api.addModule(project, "reader", file, Buffer.from(source));
    }
    api.mapModule(project, "app", "foreign", "reader", "expose.ts");
}
