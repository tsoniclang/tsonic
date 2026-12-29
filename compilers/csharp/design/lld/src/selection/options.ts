import { design } from "../../design.js";
import { OutputNames } from "./names.js";
import { type List } from "@platform/list";
import type { Choice } from "@program/targets/selection/selection";

export class CSharpOptions {
    identity: string;
    digest: ((text: string) => string) | null;
    names: OutputNames;
    markers: Map<string, string>;
    sites: Map<string, uint32>;
    nativeSources: boolean;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
    entries: List<Choice>;

    constructor() {
        design();
    }
}
