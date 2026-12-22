import { invalidRange, isUint32, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export class CaptureId implements ImplicitlyCopyable {
    private readonly creation: uint32;

    constructor(creation: uint32) {
        if (!isUint32(creation) || creation === 0xffff_ffff) invalidRange("Invalid capture position");
        this.creation = creation;
    }

    index(): uint32 { return this.creation; }
}

export class WitnessId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        if (!isUint32(position) || position === 0xffff_ffff) invalidRange("Invalid witness position");
        this.position = position;
    }

    index(): uint32 { return this.position; }
}

export class InstanceId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        if (!isUint32(position) || position === 0xffff_ffff) invalidRange("Invalid instance position");
        this.position = position;
    }

    index(): uint32 { return this.position; }
}

export function instanceKey(id: InstanceId | null): uint32 {
    return id === null ? 0 : id.index() + 1;
}

export class ModuleId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid module ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export class NodeId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid node ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export class NameId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid name ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export class DeclarationId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid declaration ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export class ScopeId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid scope ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export function sameDeclarationId(left: DeclarationId | null, right: DeclarationId): boolean {
    return left !== null && left.index() === right.index();
}

export class TypeId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid type ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    return left === null ? right === null : right !== null && left.index() === right.index();
}

export class EntryId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid entry ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}

export class ContextId implements ImplicitlyCopyable {
    private readonly ordinal: uint32;

    constructor(ordinal: uint32) {
        if (!isUint32(ordinal)) invalidRange("Invalid context ordinal");
        this.ordinal = ordinal;
    }

    index(): uint32 {
        return this.ordinal;
    }
}
