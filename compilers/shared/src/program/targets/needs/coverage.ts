import { Error } from "../../../platform/core.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, uint32 } from "../../../platform/core.js";
import type { Program } from "../../rows/program.js";
import type { SelectedBody } from "../control/bodies.js";
import type { Selection } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { Site } from "./need.js";
import type { Needs } from "./sites.js";

export class Gap implements ImplicitlyCopyable {
    readonly application: BodyId;
    readonly site: Site;
    readonly property: uint32;
    constructor(application: BodyId, site: Site, property: uint32) {
        this.application = application;
        this.site = site;
        this.property = property;
    }
}

export function uncovered(
    program: Program,
    selected: Selection,
    needs: Needs,
    requirements: Requirements,
    joined: SelectedBody,
    application: BodyId,
): Gap | null {
    throw new Error("Unfinished coverage checkpoint");
}
