/** [lld]
 * Owns: the text of a type and of an instance of a program for people
 * Excludes: how a type is written: `types/relations/type-text`
 */

import { design } from "../../design.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";

export function textOfType(program: Program, type: TypeId): string {
    design();
}

export function textOfInstance(program: Program, id: InstanceId): string {
    design();
}

export function appliedText(bindings: Bindings, headers: Headers, key: InstanceKey, reader: string): string {
    design();
}
