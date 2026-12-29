import { FormatInputPathObject as NodeFormatInputPathObject } from "path";
import type { ParsedPath_Object as NodeParsedPath } from "path";
import { ParsedPath } from "./parts";

export function fromNode(parsed: NodeParsedPath): ParsedPath {
    return new ParsedPath(
        parsed.root(),
        parsed.dir(),
        parsed.base(),
        parsed.ext(),
        parsed.name()
    );
}

export function toNode(parsed: ParsedPath): NodeFormatInputPathObject {
    let result = new NodeFormatInputPathObject();
    result.root = parsed.root;
    result.dir = parsed.dir;
    result.base = parsed.base;
    result.ext = parsed.ext;
    result.name = parsed.name;
    return result;
}
