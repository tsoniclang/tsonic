/** [lld]
 * Data and work: An address for each path and library name, its answer (already final for a reserved name), and what a
 *   missing answer reports
 * Excludes: filesystem probing
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { Finding } from "../../diagnostics/finding.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type ModuleId } from "../../source/project.js";
import { TargetSet } from "../../source/catalog.js";
import type { Span } from "../../source/span.js";

export class Address implements ImplicitlyCopyable {
    readonly owner: string;
    readonly text: string;
    readonly library: boolean;

    constructor(owner: owned<string>, text: owned<string>, library: boolean) {
        design();
    }
}

export type AddressId = Id<Address>;

export class ModulePaths {
    ending: string | null;

    constructor() {
        design();
    }

    row(id: AddressId): borrow<Address, this> {
        design();
    }

    address(this: mut<ModulePaths>, address: Address): AddressId {
        design();
    }

    offer(this: mut<ModulePaths>, id: AddressId, name: string): boolean {
        design();
    }
    targets(id: AddressId): borrow<TargetSet, this> {
        design();
    }

    connect(this: mut<ModulePaths>, id: AddressId, module: ModuleId, round: uint32): boolean {
        design();
    }

    refuse(this: mut<ModulePaths>, id: AddressId, reason: string | null, several: boolean, round: uint32): boolean {
        design();
    }

    answered(id: AddressId): boolean {
        design();
    }

    destination(id: AddressId): ModuleId | null {
        design();
    }

    finding(id: AddressId, site: Span, written: string): Finding {
        design();
    }
}
