// JS tests of the provider functions use their actual runtime arguments.
import type { NumericBits } from "./client.mjs";

export type Choice<L,R> = { readonly left:L; readonly right:R };
export type List<T> = T[];
export function createList<T>(): List<T>;
export function rowCount<T>(rows: List<T>): number;
export function appendRow<T>(rows: List<T>, item:T): void;
export function isLeft<L,R>(value:Choice<L,R>): boolean;
export function leftValue<L,R>(value:Choice<L,R>): L;
export function rightValue<L,R>(value:Choice<L,R>): R;
export function validLabel(label:string): boolean;
export function compareText(left:string, right:string): number;
export function isUint32(value:number): boolean;
export function present(target:object, domain:string): boolean;
type Codec = { readonly codec: unique symbol };
export function createFloatCodec(): Codec;
export function packFloat(codec:Codec, value:number, single:boolean): NumericBits;
export function unpackFloat(codec:Codec, value:NumericBits, single:boolean): number;
