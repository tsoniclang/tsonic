/** [lld]
 * Owns: `Run<Row, Family>` addresses one row type in one pool family
 * Excludes: storage of the list
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

export class BodyPool {}
export class VerifiedPool {}
export class ProgramPool {}
export class ReadPool {}
export class DirectRows {}

export class Run<Row, Family> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}
