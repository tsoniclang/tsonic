import { design } from "../../../design.js";
import { type Projection } from "@program/targets/control/releases";
import { Homes } from "./homes.js";
import { Levels } from "./levels.js";
import type { Source } from "../frame/source.js";

export class Plan {
    readonly projection: Projection;
    readonly levels: Levels;
    readonly homes: Homes;

    constructor(source: Source) {
        design();
    }
}
