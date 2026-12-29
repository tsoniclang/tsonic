function divide(left: float32, right: float32): float32 { return left / right; }
export function less(left: float32, right: float32): boolean { return left < right; }
function equal(left: float32, right: float32): boolean { return left === right; }
function negate(value: float32): float32 { return -value; }
const notNumber: float32 = divide(float32(0.0), float32(0.0));
const below: boolean = less(divide(float32(0.0), float32(0.0)), float32(1.0));
const same: boolean = equal(divide(float32(0.0), float32(0.0)), divide(float32(0.0), float32(0.0)));
const zeroPair: boolean = equal(float32(0.0), negate(float32(0.0)));export function main(): void {}
export function readNotNumber():float32{return notNumber;}
export function readBelow():boolean{return below;}
export function readSame():boolean{return same;}
export function readZeroPair():boolean{return zeroPair;}