/** [lld]
 * Data and work: Numeric and primitive domains, library arity, atomics and conversions
 * Excludes: resolving a spelling
 * A condition is a non-storable generic argument with no numeric, layout or value conversion.
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ConversionRule as ConversionName, TypeKind } from "../../platform/vocabulary.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import {
    domainInt8,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt128,
    domainUInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt128,
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
    libraryArray,
    libraryList,
    librarySlice,
    libraryTask,
    librarySequence,
    libraryAsyncSequence,
    libraryError,
    NumericDomain,
    libraryBlock,
    libraryUnsafeCell,
    libraryWord,
    standardTypes,
    Library,
} from "../../names/declarations/standard.js";

class Builtin implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = standardTypes + position;
    }
}

type KindEntry = NumericDomain | Library | Builtin;

export class Kind implements ImplicitlyCopyable {
    private readonly id: Id<KindEntry>;

    constructor(entry: KindEntry) {
        const position = is<NumericDomain>(entry)
            ? entry.position
            : is<Library>(entry)
              ? entry.position
              : entry.position;
        this.id = new Id<KindEntry>(position);
    }

    numeric(): boolean {
        design();
    }
    library(): boolean {
        design();
    }
    open(): boolean {
        design();
    }
    same(other: Kind): boolean {
        design();
    }

    domain(): NumericDomain | null {
        design();
    }
    family(): Library {
        design();
    }
}

export const kindInt8 = new Kind(domainInt8);
export const kindInt16 = new Kind(domainInt16);
export const kindInt32 = new Kind(domainInt32);
export const kindInt64 = new Kind(domainInt64);
export const kindInt128 = new Kind(domainInt128);
export const kindUInt8 = new Kind(domainUInt8);
export const kindUInt16 = new Kind(domainUInt16);
export const kindUInt32 = new Kind(domainUInt32);
export const kindUInt64 = new Kind(domainUInt64);
export const kindUInt128 = new Kind(domainUInt128);
export const kindFloat16 = new Kind(domainFloat16);
export const kindBFloat16 = new Kind(domainBFloat16);
export const kindFloat32 = new Kind(domainFloat32);
export const kindFloat64 = new Kind(domainFloat64);
export const kindArray = new Kind(libraryArray);
export const kindList = new Kind(libraryList);
export const kindSlice = new Kind(librarySlice);
export const kindTask = new Kind(libraryTask);
export const kindSequence = new Kind(librarySequence);
export const kindAsyncSequence = new Kind(libraryAsyncSequence);
export const kindError = new Kind(libraryError);
export const kindBlock = new Kind(libraryBlock);
export const kindUnsafeCell = new Kind(libraryUnsafeCell);
export const kindWord = new Kind(libraryWord);

export const kindBoolean = new Kind(new Builtin(0));
export const kindString = new Kind(new Builtin(1));
export const kindChar = new Kind(new Builtin(2));
export const kindNever = new Kind(new Builtin(3));
export const kindAbsence = new Kind(new Builtin(4));
export const kindVoid = new Kind(new Builtin(5));
export const kindSelf = new Kind(new Builtin(6));
export const kindTypeConstructor = new Kind(new Builtin(7));
export const kindStaticValue = new Kind(new Builtin(8));
export const kindCallable = new Kind(new Builtin(9));
export const kindUnion = new Kind(new Builtin(10));
export const kindRecord = new Kind(new Builtin(11));
export const kindNominal = new Kind(new Builtin(12));
export const kindInterface = new Kind(new Builtin(13));
export const kindWildcard = new Kind(new Builtin(14));
export const kindVariable = new Kind(new Builtin(15));
export const kindApplication = new Kind(new Builtin(16));
export const kindCondition = new Kind(new Builtin(17));
export const kindBoundEntry = new Kind(new Builtin(18));
// [lld] A value kind in its own right. It does not select primitive operations.
export const kindRefined = new Kind(new Builtin(19));
// [lld] An open scalar result. Its subject supplies the finite choices in scope.
export const kindBaseProjection = new Kind(new Builtin(20));

export function numeric(kind: Kind): NumericDomain | null {
    design();
}

export function labelOf(kind: Kind): TypeKind {
    design();
}

export function lengthVaries(kind: Kind): boolean {
    design();
}
export function hasElements(kind: Kind): boolean {
    design();
}
export function grows(kind: Kind): boolean {
    design();
}
export function hasSeparateElements(kind: Kind): boolean {
    design();
}

export function steps(kind: Kind): boolean {
    design();
}
export function produces(kind: Kind): boolean {
    design();
}

export function fallibleEnd(kind: Kind): boolean {
    design();
}

export function insideAt(kind: Kind): uint32 | null {
    design();
}

export function scalarDomain(declaration: CoreDeclaration): NumericDomain {
    design();
}

export function libraryKind(declaration: CoreDeclaration): Kind {
    design();
}

// Static arguments include every fixed-width integer, boolean, char and string.
export function staticKind(kind: Kind): boolean {
    design();
}

export function atomicDomain(kind: Kind): boolean {
    design();
}

class ConversionRule implements ImplicitlyCopyable {
    readonly label: ConversionName;

    constructor(label: ConversionName) {
        this.label = label;
    }
    same(other: ConversionRule): boolean {
        design();
    }
}

export type { ConversionRule };

export const convertPreserve = new ConversionRule("Preserve");
export const convertIntegerModulo = new ConversionRule("IntegerModulo");
export const convertTruncateOrFault = new ConversionRule("TruncateOrFault");

export function floating(kind: NumericDomain): boolean {
    design();
}

export function conversionRule(source: NumericDomain, destination: NumericDomain): ConversionRule {
    design();
}
