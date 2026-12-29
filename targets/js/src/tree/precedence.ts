import type { uint32 } from "@platform/core";

// Binding strength of JavaScript expressions, from the ECMAScript grammar.
export const sequenceStrength: uint32 = 1;
export const assignmentStrength: uint32 = 2;
export const choiceStrength: uint32 = 3;
export const coalesceStrength: uint32 = 4;
export const orStrength: uint32 = 5;
export const andStrength: uint32 = 6;
export const bitOrStrength: uint32 = 7;
export const bitXorStrength: uint32 = 8;
export const bitAndStrength: uint32 = 9;
export const equalityStrength: uint32 = 10;
export const relationStrength: uint32 = 11;
export const shiftStrength: uint32 = 12;
export const sumStrength: uint32 = 13;
export const productStrength: uint32 = 14;
export const powerStrength: uint32 = 15;
export const unaryStrength: uint32 = 16;
export const accessStrength: uint32 = 17;
export const primaryStrength: uint32 = 18;
