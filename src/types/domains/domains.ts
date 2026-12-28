import { Id } from "../../base/identity/id.js";
import { Error, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ConversionRule as ConversionName, TypeKind } from "../../platform/vocabulary.js";
import type { CoreDeclaration } from "../../names/declarations/core.js";
import { domainInt8, domainInt16, domainInt32, domainInt64, domainUInt8, domainUInt16, domainUInt32,
    domainUInt64, domainFloat16, domainBFloat16, domainFloat32, domainFloat64, libraryArray, libraryIndex, libraryList, librarySlice, libraryShared, libraryWeak,
    libraryAtomic, libraryMutex, libraryGuard, libraryTask, librarySequence, libraryAsyncSequence,
    libraryError, libraryPosition, libraryRegExp, libraryMatch, libraryUnknown, libraryMap, librarySet, NumericDomain,
    domainAt, libraryAt, numericTypes, standardTypes, Library } from "../../names/declarations/standard.js";

class Builtin implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

// A classification for queries. The interned type itself carries its own constituents.
type KindEntry = NumericDomain | Library | Builtin;

export class Kind implements ImplicitlyCopyable {
    private readonly id: Id<KindEntry>;

    constructor(entry: KindEntry) {
        // The bootstrap compiler needs each arm narrowed to read its position.
        const position = is<NumericDomain>(entry) ? entry.position : is<Library>(entry) ? entry.position : entry.position;
        this.id = new Id<KindEntry>(position);
    }

    numeric(): boolean { return this.id.position < numericTypes; }
    library(): boolean { return this.id.position >= numericTypes && this.id.position < standardTypes; }
    open(): boolean { return this.id.position >= kindVariable.id.position && this.id.position <= kindApplication.id.position; }
    same(other: Kind): boolean { return this.id.same(other.id); }

    domain(): NumericDomain | null { return this.numeric() ? domainAt(this.id.position) : null; }
    family(): Library { return libraryAt(this.id.position); }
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
export const kindMap = new Kind(libraryMap);
export const kindSet = new Kind(librarySet);
export const kindPosition = new Kind(libraryPosition);
export const kindRegExp = new Kind(libraryRegExp);
export const kindMatch = new Kind(libraryMatch);
export const kindUnknown = new Kind(libraryUnknown);

export const kindBoolean = new Kind(new Builtin(31));
export const kindString = new Kind(new Builtin(32));
export const kindChar = new Kind(new Builtin(33));
export const kindNever = new Kind(new Builtin(34));
export const kindAbsence = new Kind(new Builtin(35));
export const kindVoid = new Kind(new Builtin(36));
// One entry of a map or a set, or none. Only the compiler has values of this type.
export const kindEntry = new Kind(new Builtin(37));
export const kindSelf = new Kind(new Builtin(38));
export const kindTypeConstructor = new Kind(new Builtin(39));
export const kindStaticValue = new Kind(new Builtin(40));
export const kindCallable = new Kind(new Builtin(41));
export const kindUnion = new Kind(new Builtin(42));
export const kindRecord = new Kind(new Builtin(43));
export const kindNominal = new Kind(new Builtin(44));
export const kindInterface = new Kind(new Builtin(45));
export const kindWildcard = new Kind(new Builtin(46));
export const kindVariable = new Kind(new Builtin(47));
export const kindApplication = new Kind(new Builtin(48));

export function numeric(kind: Kind): NumericDomain | null { return kind.domain(); }

export function labelOf(kind: Kind): TypeKind {
    const domain = kind.domain();
    if (domain !== null) return domain.label();
    if (kind.library()) return kind.family().name();
    if (kind.same(kindBoolean)) return "Boolean";
    if (kind.same(kindString)) return "String";
    if (kind.same(kindChar)) return "Char";
    if (kind.same(kindNever)) return "Never";
    if (kind.same(kindAbsence)) return "Absence";
    if (kind.same(kindVoid)) return "Void";
    if (kind.same(kindEntry)) return "Entry";
    if (kind.same(kindSelf)) return "Self";
    if (kind.same(kindTypeConstructor)) return "TypeConstructor";
    if (kind.same(kindStaticValue)) return "StaticValue";
    if (kind.same(kindCallable)) return "Callable";
    if (kind.same(kindUnion)) return "Union";
    if (kind.same(kindRecord)) return "Record";
    if (kind.same(kindNominal)) return "Nominal";
    if (kind.same(kindInterface)) return "Interface";
    if (kind.same(kindWildcard)) return "Wildcard";
    if (kind.same(kindVariable)) return "Variable";
    if (kind.same(kindApplication)) return "Application";
    throw new Error("Expected a type");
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

// A producer can fail on close. A callable or interface can hide a failing end.
export function fallibleEnd(kind: Kind): boolean { return produces(kind) || kind.same(kindCallable) || kind.same(kindInterface); }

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
