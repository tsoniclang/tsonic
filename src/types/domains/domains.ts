import { type borrow, Error, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ConversionRule as ConversionName, TypeKind } from "../../platform/vocabulary.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { domainInt8, domainInt16, domainInt32, domainInt64, domainUInt8, domainUInt16, domainUInt32,
    domainUInt64, domainFloat16, domainBFloat16, domainFloat32, domainFloat64, libraryArray, libraryIndex, libraryList, librarySlice, libraryShared, libraryWeak,
    libraryAtomic, libraryMutex, libraryGuard, libraryTask, librarySequence, libraryAsyncSequence,
    libraryError, libraryPosition, libraryRegExp, libraryMatch, libraryUnknown, libraryMap, librarySet, NumericDomain,
    Library } from "../../names/declarations/standard.js";

class Builtin implements ImplicitlyCopyable {
    readonly label: TypeKind;

    constructor(label: TypeKind) { this.label = label; }
    same(other: Builtin): boolean { return this.label === other.label; }
}

// A classification for queries. The interned type itself carries its own constituents.
type Subject = NumericDomain | Library | Builtin;

export class Kind implements ImplicitlyCopyable {
    readonly subject: Subject;

    constructor(subject: Subject) { this.subject = subject; }

    numeric(): boolean { return is<NumericDomain>(this.subject); }
    // A type parameter or its application. A value of any type can be there.
    open(): boolean { return this.same(kindVariable) || this.same(kindApplication); }
    library(): boolean { return is<Library>(this.subject); }

    same(other: Kind): boolean {
        const left: borrow<Subject> = this.subject;
        const right: borrow<Subject> = other.subject;
        if (is<NumericDomain>(left)) return is<NumericDomain>(right) && left.same(right);
        if (is<Library>(left)) return is<Library>(right) && left.same(right);
        return is<Builtin>(right) && left.same(right);
    }
}

export const kindInt8 = new Kind(domainInt8);
export const kindInt16 = new Kind(domainInt16);
export const kindInt32 = new Kind(domainInt32);
export const kindInt64 = new Kind(domainInt64);
export const kindUInt8 = new Kind(domainUInt8);
export const kindUInt16 = new Kind(domainUInt16);
export const kindUInt32 = new Kind(domainUInt32);
export const kindUInt64 = new Kind(domainUInt64);
export const kindFloat16 = new Kind(domainFloat16);
export const kindBFloat16 = new Kind(domainBFloat16);
export const kindFloat32 = new Kind(domainFloat32);
export const kindFloat64 = new Kind(domainFloat64);
export const kindBoolean = new Kind(new Builtin("Boolean"));
export const kindString = new Kind(new Builtin("String"));
export const kindNever = new Kind(new Builtin("Never"));
export const kindAbsence = new Kind(new Builtin("Absence"));
export const kindVoid = new Kind(new Builtin("Void"));
export const kindArray = new Kind(libraryArray);
export const kindList = new Kind(libraryList);
export const kindSlice = new Kind(librarySlice);
export const kindIndex = new Kind(libraryIndex);
export const kindShared = new Kind(libraryShared);
export const kindWeak = new Kind(libraryWeak);
export const kindAtomic = new Kind(libraryAtomic);
export const kindMutex = new Kind(libraryMutex);
export const kindGuard = new Kind(libraryGuard);
export const kindTask = new Kind(libraryTask);
export const kindSequence = new Kind(librarySequence);
export const kindAsyncSequence = new Kind(libraryAsyncSequence);
export const kindError = new Kind(libraryError);
export const kindPosition = new Kind(libraryPosition);
export const kindRegExp = new Kind(libraryRegExp);
export const kindMatch = new Kind(libraryMatch);
export const kindUnknown = new Kind(libraryUnknown);
export const kindMap = new Kind(libraryMap);
export const kindSet = new Kind(librarySet);
// One entry of a map or a set, or none. Only the compiler has values of this type.
export const kindEntry = new Kind(new Builtin("Entry"));
export const kindSelf = new Kind(new Builtin("Self"));
export const kindTypeConstructor = new Kind(new Builtin("TypeConstructor"));
export const kindStaticValue = new Kind(new Builtin("StaticValue"));
export const kindCallable = new Kind(new Builtin("Callable"));
export const kindVariable = new Kind(new Builtin("Variable"));
export const kindUnion = new Kind(new Builtin("Union"));
export const kindRecord = new Kind(new Builtin("Record"));
export const kindNominal = new Kind(new Builtin("Nominal"));
export const kindInterface = new Kind(new Builtin("Interface"));
export const kindApplication = new Kind(new Builtin("Application"));
export const kindWildcard = new Kind(new Builtin("Wildcard"));

export function numeric(kind: Kind): NumericDomain | null {
    const value: borrow<Subject> = kind.subject;
    return is<NumericDomain>(value) ? value : null;
}

// The number of elements is known only when the program runs.
export function lengthVaries(kind: Kind): boolean { return kind.same(kindList) || kind.same(kindSlice); }
export function hasElements(kind: Kind): boolean { return kind.same(kindArray) || lengthVaries(kind); }
export function hasEntries(kind: Kind): boolean { return kind.same(kindMap) || kind.same(kindSet); }
// It owns any number of values.
export function grows(kind: Kind): boolean { return kind.same(kindList) || hasEntries(kind); }

// Its values are given one after another.
export function steps(kind: Kind): boolean { return kind.same(kindSequence) || kind.same(kindAsyncSequence); }
// It has a body that can still run, and hands out what that gives.
export function produces(kind: Kind): boolean { return kind.same(kindTask) || steps(kind); }

// Which type argument is the type of what is inside: an element, the value of an entry, or the key in a set.
export function insideAt(kind: Kind): uint32 | null {
    if (kind.same(kindMap)) return 1;
    if (hasElements(kind) || kind.same(kindSet)) return 0;
    return null;
}

export function scalarDomain(declaration: CoreDeclaration): NumericDomain {
    const value = declaration.meaning;
    if (!is<NumericDomain>(value)) throw new Error("Expected scalar declaration");
    return value;
}

export function libraryKind(declaration: CoreDeclaration): Kind {
    const value = declaration.meaning;
    if (!is<Library>(value)) throw new Error("Expected library declaration");
    return new Kind(value);
}

export function libraryArity(kind: Kind): uint32 {
    const value: borrow<Subject> = kind.subject;
    if (!is<Library>(value)) throw new Error("Expected library type");
    return value.arity;
}

export function atomicDomain(kind: Kind): boolean {
    const value = numeric(kind);
    return kind.same(kindBoolean) || (value !== null && !floating(value));
}

class ConversionRule implements ImplicitlyCopyable {
    readonly label: ConversionName;

    constructor(label: ConversionName) { this.label = label; }
    same(other: ConversionRule): boolean { return this.label === other.label; }
}

export type { ConversionRule };

export const convertPreserve = new ConversionRule("Preserve");
export const convertIntegerModulo = new ConversionRule("IntegerModulo");
export const convertRoundInteger = new ConversionRule("RoundInteger");
export const convertTruncateOrFault = new ConversionRule("TruncateOrFault");
export const convertRoundFloat = new ConversionRule("RoundFloat");

export function floating(kind: NumericDomain): boolean {
    return kind.same(domainFloat16) || kind.same(domainBFloat16) || kind.same(domainFloat32) || kind.same(domainFloat64);
}

export function conversionRule(source: NumericDomain, destination: NumericDomain): ConversionRule {
    if (source.same(destination)) return convertPreserve;
    if (floating(source)) return floating(destination) ? convertRoundFloat : convertTruncateOrFault;
    return floating(destination) ? convertRoundInteger : convertIntegerModulo;
}
