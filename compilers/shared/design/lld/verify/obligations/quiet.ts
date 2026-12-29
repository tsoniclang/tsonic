/** [lld]
 * Owns: Which operations have nothing to do with loans, from the body, evidence and inputs of the course
 * Excludes: The state of the walk
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Course } from "../effects/course.js";
import type { Evidence } from "../state/evidence.js";
import type { Fallible } from "./fallible.js";

export function lends(body: Body, evidence: Evidence): boolean {
    design();
}

export class Quiet {
    constructor(course: Course, fallible: Fallible, asked: boolean) {
        design();
    }

    at(operation: OperationId): boolean {
        design();
    }
}
