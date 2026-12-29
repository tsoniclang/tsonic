import type { uint32 } from "@platform/core";

// Binding strength of the expressions of Mojo, from its manual.
export const choiceStrength: uint32 = 1;
export const orStrength: uint32 = 2;
export const andStrength: uint32 = 3;
export const notStrength: uint32 = 4;
export const relationStrength: uint32 = 5;
export const bitOrStrength: uint32 = 6;
export const bitXorStrength: uint32 = 7;
export const bitAndStrength: uint32 = 8;
export const shiftStrength: uint32 = 9;
export const sumStrength: uint32 = 10;
export const productStrength: uint32 = 11;
export const unaryStrength: uint32 = 12;
export const powerStrength: uint32 = 13;
export const accessStrength: uint32 = 14;
export const primaryStrength: uint32 = 15;
