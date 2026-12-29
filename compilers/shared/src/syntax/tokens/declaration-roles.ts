import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { NodeKind } from "../../platform/vocabulary.js";

class RoutineRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: RoutineRole): boolean {
        return this.label === other.label;
    }
}

export type { RoutineRole };

export const routineFunction = new RoutineRole("Function");
export const routineMethod = new RoutineRole("Method");
export const routineStaticMethod = new RoutineRole("StaticMethod");
export const routineRequirement = new RoutineRole("Requirement");

class ContractRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: ContractRole): boolean {
        return this.label === other.label;
    }
}

export type { ContractRole };

export const contractClass = new ContractRole("Class");
export const contractExternalClass = new ContractRole("ExternalClass");
export const contractInterface = new ContractRole("Interface");

// A class of the program or of a library.
export function classRole(role: ContractRole): boolean {
    return !role.same(contractInterface);
}

class ParameterRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: ParameterRole): boolean {
        return this.label === other.label;
    }
}

export type { ParameterRole };

export const ordinaryParameter = new ParameterRole("Parameter");
// `...values: Slice<T>`
export const restParameter = new ParameterRole("RestParameter");
export const receiverParameterRole = new ParameterRole("ReceiverParameter");
export const arrowParameterRole = new ParameterRole("ArrowParameter");
export const catchParameterRole = new ParameterRole("CatchParameter");
export const loopItemRole = new ParameterRole("LoopItem");
export const signatureParameter = new ParameterRole("SignatureInput");

class ModuleAction implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: ModuleAction): boolean {
        return this.label === other.label;
    }
}

export type { ModuleAction };

export const moduleImport = new ModuleAction("Import");
export const moduleTypeImport = new ModuleAction("TypeImport");
export const moduleExportList = new ModuleAction("ExportList");
export const moduleTypeExport = new ModuleAction("TypeExport");

class LinkRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: LinkRole): boolean {
        return this.label === other.label;
    }
}

export type { LinkRole };

export const ordinaryLink = new LinkRole("Link");
export const typeOnlyLink = new LinkRole("TypeLink");
export const namespaceLink = new LinkRole("NamespaceLink");

class SequenceRole implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) {
        this.label = label;
    }
    same(other: SequenceRole): boolean {
        return this.label === other.label;
    }
}

export type { SequenceRole };

export const sequenceTypeArguments = new SequenceRole("TypeArguments");
export const sequenceTypeParameters = new SequenceRole("TypeParameters");
// `{ name: T }`. In `origins` it gives fields their origins.
export const sequenceRecord = new SequenceRole("RecordType");
export const sequenceRecordField = new SequenceRole("RecordField");
// `[A, B]` in `typefn<[A, B]>`. An entry has its bounds, and none for `_`.
export const sequenceEntries = new SequenceRole("ConstructorEntries");
export const sequenceEntry = new SequenceRole("ConstructorEntry");
export const sequenceImplements = new SequenceRole("Implements");
export const sequenceConstructorTarget = new SequenceRole("ConstructorTarget");
