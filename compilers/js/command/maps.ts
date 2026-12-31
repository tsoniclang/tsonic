// A map beside each module, and the line that names it.
import { basename } from "node:path";
import { urlPath } from "../src/selection/modules";
import { quoted } from "@command/output/json";
import { List, rowAt, rowCount } from "@platform/list";
import { pathTo } from "./reader";

export function mapPath(module: string): string {
    return `${module}.map`;
}

export function mapComment(module: string): string {
    return `//# sourceMappingURL=${urlPath(mapPath(basename(module)))}\n`;
}

export function mapText(folder: string, sources: List<string>, mappings: string): string {
    let paths = "";
    for (let i: uint32 = 0; i < rowCount(sources); i += 1) {
        if (i !== 0) {
            paths += ", ";
        }
        paths += quoted(pathTo(folder, rowAt(sources, i)));
    }
    return `{ "version": 3, "sources": [${paths}], "names": [], "mappings": "${mappings}" }\n`;
}
