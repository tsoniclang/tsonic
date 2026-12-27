import { move } from "@platform/core";
import { createList } from "@platform/list";
import { project, type Projection, type Retained } from "@program/targets/control/releases";
import { Outline } from "@program/rows/outline";
import { Homes } from "./homes.js";
import { Levels } from "./levels.js";
import type { Source } from "../frame/source.js";

// JavaScript needs no physical storage ends in addition to the checked work.
export class Plan {
    readonly outline: Outline;
    readonly projection: Projection;
    readonly levels: Levels;
    readonly homes: Homes;

    constructor(source: Source) {
        const outline = new Outline(source.code.body);
        const projection = project(source.program, source.layout.bodies, source.body, createList<Retained>());
        const levels = new Levels(outline, projection, source.code);
        this.homes = new Homes(source, projection, levels, outline);
        this.levels = move(levels);
        this.outline = move(outline);
        this.projection = move(projection);
    }
}
