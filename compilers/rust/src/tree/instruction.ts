import {
    Interior,
    Storage,
    type MachineOp,
    interiorAccess,
    interiorInspect,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
} from "@core/operations/machine";
import { is } from "@platform/core";
import { type Carrier } from "@types/rows/carrier";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Kind } from "@types/domains/domains";
import type { RoutineName } from "./routine.js";
import { kindBoolean } from "@types/domains/domains";
import {
    domainInt8,
    domainInt16,
    domainInt32,
    domainInt64,
    domainUInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
} from "@names/declarations/standard";

export class MachineElement implements ImplicitlyCopyable {
    readonly carrier: Carrier | null;
    readonly kind: Kind;
    readonly address: boolean;
    readonly policy: uint32;

    readonly executor: boolean;
    constructor(carrier: Carrier | null, kind: Kind, address: boolean, policy: uint32, executor: boolean) {
        this.executor = executor;
        this.carrier = carrier;
        this.kind = kind;
        this.address = address;
        this.policy = policy;
    }
}

import type { Block } from "./block.js";

export class Growth implements ImplicitlyCopyable {
    readonly routine: RoutineName;
    readonly fails: boolean;
    readonly executor: boolean;

    readonly failure: Block | null;

    constructor(routine: RoutineName, fails: boolean, executor: boolean, failure: Block | null) {
        this.failure = failure;
        this.routine = routine;
        this.fails = fails;
        this.executor = executor;
    }
}

// Integer and Boolean atomic cells have no Rust type parameter. Select the concrete width
// here for both declarations and constructor paths.
export function atomicName(kind: Kind): string | null {
    if (kind.same(kindBoolean)) {
        return "std::sync::atomic::AtomicBool";
    }
    const domain = kind.domain();
    if (domain === null) {
        return null;
    }
    if (domain.same(domainInt8)) {
        return "std::sync::atomic::AtomicI8";
    }
    if (domain.same(domainInt16)) {
        return "std::sync::atomic::AtomicI16";
    }
    if (domain.same(domainInt32)) {
        return "std::sync::atomic::AtomicI32";
    }
    if (domain.same(domainInt64)) {
        return "std::sync::atomic::AtomicI64";
    }
    if (domain.same(domainUInt8)) {
        return "std::sync::atomic::AtomicU8";
    }
    if (domain.same(domainUInt16)) {
        return "std::sync::atomic::AtomicU16";
    }
    if (domain.same(domainUInt32)) {
        return "std::sync::atomic::AtomicU32";
    }
    if (domain.same(domainUInt64)) {
        return "std::sync::atomic::AtomicU64";
    }
    return null;
}

// The caller must supply this exact grant. The machine entry checks
// extents. It cannot prove initialization, ownership or exclusion.
export function machinePremise(op: MachineOp): string | null {
    if (is<Interior>(op)) {
        if (interiorAccess.same(op.action)) {
            return "exclusive cell loan";
        }
        if (interiorInspect.same(op.action)) {
            return "cell loan excludes writers";
        }
    } else if (is<Storage>(op)) {
        const action = op.action;
        if (storageRead.same(action)) {
            return "slot live and stable for this loan";
        }
        if (storageEdit.same(action)) {
            return "slot live and exclusive for this loan";
        }
        if (storageTake.same(action) || storageEnd.same(action)) {
            return "live slot becomes empty after the last loan";
        }
        if (storageTransfer.same(action)) {
            return "disjoint live source and empty destination";
        }
        if (storageSlide.same(action)) {
            return "live source and vacant destination outside overlap";
        }
    }
    return null;
}
