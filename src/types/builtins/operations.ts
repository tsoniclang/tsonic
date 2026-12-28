import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import { mutablePassing, ownedPassing, type PassingMode, readPassing } from "../rows/type-rows.js";

// What an operation does with the elements of the list, or with the values of the map, that is its first input.
class ElementUse implements ImplicitlyCopyable {
    // The last input goes into an element.
    readonly adds: boolean;
    // The result was an element.
    readonly takes: boolean;
    // Some elements are released when the operation has ended.
    readonly releases: boolean;
    // `null` as the result says that there was no element.
    readonly misses: boolean;
    // Elements change places.
    readonly mixes: boolean;

    constructor(adds: boolean, takes: boolean, releases: boolean, misses: boolean, mixes: boolean) {
        this.adds = adds;
        this.takes = takes;
        this.releases = releases;
        this.misses = misses;
        this.mixes = mixes;
    }
}

export type { ElementUse };

const noElements = new ElementUse(false, false, false, false, false);

export const addElements = new ElementUse(true, false, false, false, false);
export const clearElements = new ElementUse(false, false, true, false, false);
export const popElement = new ElementUse(false, true, false, true, false);
export const removeElement = new ElementUse(false, true, false, false, false);
export const swapElements = new ElementUse(false, false, false, false, true);
export const resizeElements = new ElementUse(true, false, true, false, false);

class Effect implements ImplicitlyCopyable {
    // The number of inputs from which on it can fail, or zero if it cannot.
    readonly failsWith: uint32;
    // Whether the inputs go into new shared storage.
    readonly stores: boolean;
    // The result is a loan rooted at the first input.
    readonly lends: boolean;
    readonly elements: ElementUse;
    // The last input is a function, and it is called during the operation.
    readonly calls: boolean;

    constructor(failsWith: uint32, stores: boolean, lends: boolean, elements: ElementUse, calls: boolean) {
        this.failsWith = failsWith;
        this.stores = stores;
        this.lends = lends;
        this.elements = elements;
        this.calls = calls;
    }
}

const harmless = new Effect(0, false, false, noElements, false);
const fallible = new Effect(1, false, false, noElements, false);
const fallibleFromThree = new Effect(3, false, false, noElements, false);
const storing = new Effect(0, true, false, noElements, false);
const lending = new Effect(2, false, true, noElements, false);
const calling = new Effect(1, false, false, noElements, true);
const adding = new Effect(0, false, false, addElements, false);
const clearing = new Effect(0, false, false, clearElements, false);

// How the inputs are passed. Without a receiver the first written input is the first one here.
class Inputs implements ImplicitlyCopyable {
    private readonly first: PassingMode;
    private readonly second: PassingMode;
    private readonly third: PassingMode;

    constructor(first: PassingMode, second: PassingMode, third: PassingMode) {
        this.first = first;
        this.second = second;
        this.third = third;
    }

    at(position: uint32): PassingMode {
        if (position > 2) return ownedPassing;
        return position === 0 ? this.first : position === 1 ? this.second : this.third;
    }
}

const given = new Inputs(ownedPassing, ownedPassing, ownedPassing);
const reading = new Inputs(readPassing, readPassing, readPassing);
const readingValue = new Inputs(readPassing, ownedPassing, ownedPassing);
const changing = new Inputs(mutablePassing, ownedPassing, ownedPassing);
// The key of a map is only read.
const searching = new Inputs(mutablePassing, readPassing, ownedPassing);
const filling = new Inputs(mutablePassing, ownedPassing, readPassing);

class Family implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Family): boolean { return this.label === other.label; }
}

const familyResource = new Family("resource");
export const familyList = new Family("list");
export const familyText = new Family("text");
export const familyMap = new Family("map");
const familyPattern = new Family("pattern");
const familyUnknown = new Family("unknown");
export const familyPlace = new Family("place");

// An operation of a type that the language has. Typing, core and a backend name it by its constant.
class BuiltIn implements ImplicitlyCopyable {
    readonly label: string;
    readonly family: Family;
    readonly inputs: Inputs;
    readonly effect: Effect;

    constructor(label: string, family: Family, inputs: Inputs, effect: Effect) {
        this.label = label;
        this.family = family;
        this.inputs = inputs;
        this.effect = effect;
    }

    same(other: BuiltIn): boolean { return this.label === other.label; }

    // Whether a call with this number of inputs can fail.
    fails(inputs: uint32): boolean { return this.effect.failsWith !== 0 && inputs >= this.effect.failsWith; }

    // Whether a call writes the whole of what its first input refers to. A target needs no storage for this loan.
    replaces(): boolean { return this.family.same(familyPlace); }

    resultMode(): PassingMode {
        if (!this.effect.lends) return ownedPassing;
        // Raw interior access grants an exclusive loan through a read of the cell.
        return this.same(builtCellAccess) ? mutablePassing : this.inputs.at(0);
    }
}

export type { BuiltIn };

export const builtShared = new BuiltIn("create Shared", familyResource, given, storing);
export const builtAtomic = new BuiltIn("create Atomic", familyResource, given, storing);
export const builtWordInit = new BuiltIn("init word", familyResource, given, harmless);

// A range transfer takes a second exclusive block. Its remaining arguments are counts.
const transferring = new Inputs(mutablePassing, ownedPassing, mutablePassing);
const projecting = new Effect(0, false, true, noElements, false);
export const builtBlockAllocate = new BuiltIn("block allocate", familyResource, given, harmless);
export const builtBlockCapacity = new BuiltIn("block capacity", familyResource, readingValue, harmless);
export const builtBlockPut = new BuiltIn("block put", familyResource, changing, harmless);
export const builtBlockRead = new BuiltIn("block read", familyResource, readingValue, projecting);
export const builtBlockEdit = new BuiltIn("block edit", familyResource, changing, projecting);
export const builtBlockTake = new BuiltIn("block take", familyResource, changing, harmless);
export const builtBlockEnd = new BuiltIn("block end", familyResource, changing, harmless);
export const builtBlockTransfer = new BuiltIn("block transfer", familyResource, transferring, harmless);
export const builtBlockSlide = new BuiltIn("block slide", familyResource, changing, harmless);
export const builtBlockFree = new BuiltIn("block free", familyResource, given, harmless);
export const builtCellEnclose = new BuiltIn("cell enclose", familyResource, given, harmless);
export const builtCellOpen = new BuiltIn("cell open", familyResource, given, harmless);
export const builtCellExclusive = new BuiltIn("cell exclusive", familyResource, changing, projecting);
export const builtCellAccess = new BuiltIn("cell access", familyResource, readingValue, projecting);
export const builtCellInspect = new BuiltIn("cell inspect", familyResource, readingValue, projecting);
export const builtMutex = new BuiltIn("create Mutex", familyResource, given, storing);
export const builtErrorText = new BuiltIn("error text", familyResource, reading, harmless);
export const builtWeaken = new BuiltIn("weaken", familyResource, reading, harmless);
export const builtUpgrade = new BuiltIn("upgrade", familyResource, reading, harmless);
export const builtLoad = new BuiltIn("load", familyResource, reading, harmless);
export const builtStore = new BuiltIn("store", familyResource, readingValue, harmless);
export const builtAtomicExchange = new BuiltIn("atomic exchange", familyResource, readingValue, harmless);
export const builtFetchAdd = new BuiltIn("fetch add", familyResource, readingValue, harmless);
export const builtCompareExchange = new BuiltIn("compare exchange", familyResource, readingValue, harmless);
export const builtLock = new BuiltIn("lock", familyResource, reading, fallible);

export const builtCount = new BuiltIn("count", familyList, reading, harmless);
export const builtAdd = new BuiltIn("add", familyList, changing, adding);
// The position was checked before. Then the later elements move up.
export const builtInsert = new BuiltIn("insert", familyList, changing, adding);
export const builtPop = new BuiltIn("pop", familyList, changing, new Effect(0, false, false, popElement, false));
export const builtRemove = new BuiltIn("remove", familyList, changing, new Effect(1, false, false, removeElement, false));
export const builtExchange = new BuiltIn("exchange", familyList, changing, new Effect(1, false, false, swapElements, false));
export const builtClear = new BuiltIn("clear", familyList, changing, clearing);
export const builtReserve = new BuiltIn("reserve", familyList, changing, harmless);
export const builtResize = new BuiltIn("resize", familyList, filling, new Effect(0, false, false, resizeElements, false));
// A second input is the start, a third one the end. With one input it is the whole.
export const builtPart = new BuiltIn("part", familyList, readingValue, lending);
export const builtPartToChange = new BuiltIn("part to change", familyList, changing, lending);
// Only typing has these two. In core they are a `Split`, which has two results.
export const builtHalves = new BuiltIn("halves", familyList, readingValue, lending);
export const builtHalvesToChange = new BuiltIn("halves to change", familyList, changing, lending);

export const builtMap = new BuiltIn("create Map", familyMap, given, harmless);
export const builtSet = new BuiltIn("create Set", familyMap, given, harmless);
// Only typing has this one. In core it is a `Find` and `found`.
export const builtHas = new BuiltIn("has", familyMap, reading, harmless);
export const builtGet = new BuiltIn("get", familyMap, reading, new Effect(0, false, false, new ElementUse(false, false, false, true, false), false));
// Only typing has this one: the `get` of a value that is not copied by itself. In core it is a `Find` and a loan of the entry.
export const builtLook = new BuiltIn("look", familyMap, reading, new Effect(0, false, true, new ElementUse(false, false, false, true, false), false));
export const builtPut = new BuiltIn("put", familyMap, changing, new Effect(0, false, false, resizeElements, false));
export const builtReplace = new BuiltIn("replace", familyMap, changing, new Effect(0, false, false, new ElementUse(true, true, false, true, false), false));
export const builtTake = new BuiltIn("take", familyMap, searching, new Effect(0, false, false, popElement, false));
export const builtInclude = new BuiltIn("include", familyMap, changing, harmless);
export const builtExclude = new BuiltIn("exclude", familyMap, searching, harmless);
// Test the position returned by Find.
export const builtFound = new BuiltIn("found", familyMap, given, harmless);

export const builtJoin = new BuiltIn("join", familyText, reading, harmless);
export const builtIsEmpty = new BuiltIn("is empty", familyText, reading, harmless);
export const builtByteCount = new BuiltIn("byte count", familyText, reading, harmless);
export const builtCharacterCount = new BuiltIn("character count", familyText, reading, harmless);
export const builtCompare = new BuiltIn("compare", familyText, reading, harmless);
export const builtContains = new BuiltIn("contains", familyText, reading, harmless);
export const builtStartsWith = new BuiltIn("starts with", familyText, reading, harmless);
export const builtEndsWith = new BuiltIn("ends with", familyText, reading, harmless);
export const builtSplit = new BuiltIn("split", familyText, reading, fallible);
// Another text in place of each occurrence, from left to right.
export const builtReplaceAll = new BuiltIn("replace all", familyText, reading, fallible);
export const builtTrim = new BuiltIn("trim", familyText, reading, harmless);
export const builtUpper = new BuiltIn("upper", familyText, reading, harmless);
export const builtLower = new BuiltIn("lower", familyText, reading, harmless);
export const builtToBytes = new BuiltIn("to bytes", familyText, reading, harmless);
export const builtStart = new BuiltIn("start", familyText, reading, harmless);
export const builtEnd = new BuiltIn("end", familyText, reading, harmless);
// With a third input the search begins there, and it fails if that is a position of another text.
export const builtFind = new BuiltIn("find", familyText, reading, fallibleFromThree);
export const builtFindLast = new BuiltIn("find last", familyText, reading, harmless);
export const builtSlice = new BuiltIn("slice", familyText, reading, fallible);
export const builtOffset8 = new BuiltIn("offset 8", familyText, reading, fallible);
export const builtAt8 = new BuiltIn("at 8", familyText, readingValue, harmless);
export const builtOffset16 = new BuiltIn("offset 16", familyText, reading, fallible);
export const builtAt16 = new BuiltIn("at 16", familyText, readingValue, harmless);
export const builtAfter = new BuiltIn("after", familyText, reading, harmless);
export const builtNext = new BuiltIn("next", familyText, reading, harmless);
export const builtPrevious = new BuiltIn("previous", familyText, reading, harmless);
export const builtCharacter = new BuiltIn("character", familyText, given, fallible);
export const builtCharCode = new BuiltIn("char code", familyText, reading, harmless);
export const builtCode8 = new BuiltIn("code8", familyText, reading, fallible);
export const builtCode16 = new BuiltIn("code16", familyText, reading, fallible);
export const builtCode = new BuiltIn("code", familyText, reading, harmless);
// The type of the call is the number that this gives.
export const builtParse = new BuiltIn("parse", familyText, reading, harmless);
export const builtFromCode = new BuiltIn("from code", familyText, given, harmless);
export const builtFromBytes = new BuiltIn("from bytes", familyText, reading, harmless);
// A second input is the flags.
export const builtRegExp = new BuiltIn("create RegExp", familyPattern, reading, fallible);
export const builtTest = new BuiltIn("test", familyPattern, reading, harmless);
// With a third input the search begins there, as in a text.
export const builtMatch = new BuiltIn("match", familyPattern, reading, fallibleFromThree);
export const builtMatches = new BuiltIn("matches", familyPattern, reading, harmless);
// Another text in place of the first match, or of each.
export const builtSwap = new BuiltIn("swap", familyPattern, reading, harmless);
export const builtSwapAll = new BuiltIn("swap all", familyPattern, reading, harmless);
// The same with what a function makes of the match.
export const builtRewrite = new BuiltIn("rewrite", familyPattern, reading, calling);
export const builtRewriteAll = new BuiltIn("rewrite all", familyPattern, reading, calling);
export const builtDivide = new BuiltIn("divide", familyPattern, reading, harmless);
export const builtMatchText = new BuiltIn("match text", familyPattern, reading, harmless);
export const builtMatchStart = new BuiltIn("match start", familyPattern, reading, harmless);
export const builtMatchEnd = new BuiltIn("match end", familyPattern, reading, harmless);
// A group by its number, and by its name.
export const builtGroup = new BuiltIn("group", familyPattern, readingValue, fallible);
export const builtGroupStart = new BuiltIn("group start", familyPattern, readingValue, fallible);
export const builtGroupEnd = new BuiltIn("group end", familyPattern, readingValue, fallible);
export const builtNamed = new BuiltIn("named group", familyPattern, reading, fallible);
export const builtNamedStart = new BuiltIn("named group start", familyPattern, reading, fallible);
export const builtNamedEnd = new BuiltIn("named group end", familyPattern, reading, fallible);

// A value goes into an `Unknown`. The type of the call is the type of the value.
export const builtUnknown = new BuiltIn("create Unknown", familyUnknown, given, harmless);
export const builtAsText = new BuiltIn("as text", familyUnknown, reading, harmless);
export const builtAsTruth = new BuiltIn("as truth", familyUnknown, reading, harmless);
// The type of the call is the number that this gives.
export const builtAsNumber = new BuiltIn("as number", familyUnknown, reading, harmless);
export const builtIsAbsent = new BuiltIn("is absent", familyUnknown, reading, harmless);

// A value goes into the place, and the call gives back what was there.
export const builtReplaceValue = new BuiltIn("replace value", familyPlace, changing, harmless);
