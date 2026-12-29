import { readFileSync } from "node:fs";

export const graphFiles = ["model", "model/types", "model/functions", "model/expressions", "expose"].map(file => {
    const url = new URL(`./reader/${file}.tsonic.ts`, import.meta.url);
    return [file + ".ts", readFileSync(url, "utf8")];
});

export const schemaBytes = graphFiles.reduce((total, [, text]) => total + Buffer.byteLength(text), 0);

export const graphImports = `
import { TypeReference, TypeAst, FunctionAst, BasicType, ListType, RecordType } from "foreign";
import { ast } from "lang:ast";
import { code, comptime } from "lang:comptime";
`;

export function addSchema(api, project, broken = false) {
    for (const [file, text] of graphFiles) {
        const source = broken ? text.replace("readonly hidden: boolean", "hidden: boolean") : text;
        api.addModule(project, "reader", file, Buffer.from(source));
    }
    api.mapModule(project, "app", "foreign", "reader", "expose.ts");
}
