/** [lld]
 * Owns: Which classes, records, unions and function types the output has, and in which file.
 * Resolve the packed lane role to the fixed-array alias with both closed arguments.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import { type FieldName } from "../layout/class.js";
import { type Links, type Providers } from "./links.js";
import { Refusal } from "@program/targets/refusal";
import { type List } from "@platform/list";
import { IdList } from "@base/identity/list";
import type { DeliveryKey } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { TypeRow } from "@types/rows/type-rows";

export class OutputStructs {
    types: IdList<TypeRow>;
    deliveries: IdList<DeliveryKey>;

    exposed: uint32;
    sequences: IdList<TypeRow>;

    constructor(program: Program, selection: Selection) {
        design();
    }

    resolve(
        this: mut<OutputStructs>,
        program: Program,
        classes: Links,
        fields: List<FieldName>,
        selection: Selection,
        providers: Providers,
    ): Refusal | null {
        design();
    }

    path(i: uint32): borrow<string, this> {
        design();
    }
}
