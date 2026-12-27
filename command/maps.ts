// Source maps: a file beside each module, and the line of the module that names it.
import { quoted } from "@command/output/json";

export function mapPath(module: string): string { return `${module}.map`; }

// Both files are in the same folder.
export function mapComment(module: string): string { return `//# sourceMappingURL=${mapPath(module)}\n`; }

// `source` is the path of the source from the folder of the map, as a URL. The text of the source is not in the map.
export function mapText(source: string, mappings: string): string {
    return `{ "version": 3, "sources": [${quoted(source)}], "names": [], "mappings": "${mappings}" }\n`;
}
