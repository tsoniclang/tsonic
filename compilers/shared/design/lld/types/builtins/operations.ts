/** [lld]
 * Data and work: One constant for each operation of a type of the library: how inputs are passed, whether it fails,
 *   what it does with elements
 * Excludes: names of members
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import { mutablePassing, ownedPassing, type PassingMode, readPassing } from "../rows/type-rows.js";

class ElementUse implements ImplicitlyCopyable {
    readonly adds: boolean;
    readonly takes: boolean;
    readonly releases: boolean;
    readonly misses: boolean;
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
    readonly failsWith: uint32;
    readonly lends: boolean;
    readonly elements: ElementUse;

    constructor(failsWith: uint32, lends: boolean, elements: ElementUse) {
        this.failsWith = failsWith;
        this.lends = lends;
        this.elements = elements;
    }
}

const harmless = new Effect(0, false, noElements);
const fallible = new Effect(1, false, noElements);
const lending = new Effect(2, true, noElements);
const adding = new Effect(0, false, addElements);
const clearing = new Effect(0, false, clearElements);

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
        design();
    }
}

const given = new Inputs(ownedPassing, ownedPassing, ownedPassing);
const reading = new Inputs(readPassing, readPassing, readPassing);
const readingValue = new Inputs(readPassing, ownedPassing, ownedPassing);
const changing = new Inputs(mutablePassing, ownedPassing, ownedPassing);
const filling = new Inputs(mutablePassing, ownedPassing, readPassing);

class Family implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Family): boolean {
        design();
    }
}

const familyResource = new Family("resource");
export const familyList = new Family("list");
export const familyText = new Family("text");
export const familyPlace = new Family("place");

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

    same(other: BuiltIn): boolean {
        design();
    }

    fails(inputs: uint32): boolean {
        design();
    }

    replaces(): boolean {
        design();
    }

    resultMode(): PassingMode {
        design();
    }
}

export type { BuiltIn };

export const builtWordInit = new BuiltIn("init word", familyResource, given, harmless);

const transferring = new Inputs(mutablePassing, ownedPassing, mutablePassing);
const projecting = new Effect(0, true, noElements);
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
export const builtErrorText = new BuiltIn("error text", familyResource, reading, harmless);
export const builtLoad = new BuiltIn("load", familyResource, reading, harmless);
export const builtStore = new BuiltIn("store", familyResource, readingValue, harmless);
export const builtAtomicExchange = new BuiltIn("atomic exchange", familyResource, readingValue, harmless);
export const builtFetchAdd = new BuiltIn("fetch add", familyResource, readingValue, harmless);
export const builtCompareExchange = new BuiltIn("compare exchange", familyResource, readingValue, harmless);

export const builtCount = new BuiltIn("count", familyList, reading, harmless);
export const builtAdd = new BuiltIn("add", familyList, changing, adding);
export const builtInsert = new BuiltIn("insert", familyList, changing, adding);
export const builtPop = new BuiltIn("pop", familyList, changing, new Effect(0, false, popElement));
export const builtRemove = new BuiltIn("remove", familyList, changing, new Effect(1, false, removeElement));
export const builtExchange = new BuiltIn("exchange", familyList, changing, new Effect(1, false, swapElements));
export const builtClear = new BuiltIn("clear", familyList, changing, clearing);
export const builtReserve = new BuiltIn("reserve", familyList, changing, harmless);
export const builtResize = new BuiltIn("resize", familyList, filling, new Effect(0, false, resizeElements));
export const builtPart = new BuiltIn("part", familyList, readingValue, lending);
export const builtPartToChange = new BuiltIn("part to change", familyList, changing, lending);
export const builtHalves = new BuiltIn("halves", familyList, readingValue, lending);
export const builtHalvesToChange = new BuiltIn("halves to change", familyList, changing, lending);

export const builtCharacter = new BuiltIn("character", familyText, given, fallible);
export const builtCharCode = new BuiltIn("char code", familyText, reading, harmless);
export const builtCode8 = new BuiltIn("code8", familyText, reading, fallible);
export const builtCode16 = new BuiltIn("code16", familyText, reading, fallible);
export const builtReplaceValue = new BuiltIn("replace value", familyPlace, changing, harmless);
