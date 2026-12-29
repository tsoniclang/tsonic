// An attribute of a described library retains its item id across an import alias.
// Each target checks its support separately after the shared compiler accepts it.
import { build } from "./current.mjs";
import { projectOf } from "./read.mjs";

export function describedAttribute(api) {
    const source = [
        'import { attr } from "lang:attributes";',
        'import { Table as Data } from "table-map";',
        'attr(Data("points", { schema: "public" }));',
        "class Point { x: int32; constructor(x: int32) { this.x = x; } }",
        "export function run(): int32 { return new Point(6).x; }",
    ];
    const item = {
        id: "mapping.Table",
        name: "Table",
        text: "export declare function Table(name: string): void;",
        facts: { markerSite: ["class"], markerNamed: ["schema:string"] },
    };
    const project = projectOf({
        source,
        library: true,
        maps: [["app", "table-map", ["reader", "mapping"]]],
        libraries: [{ instance: "reader", module: "mapping", native: "Mapping", content: "1", items: [item] }],
    });
    return api.checkSource(build(api, project));
}
