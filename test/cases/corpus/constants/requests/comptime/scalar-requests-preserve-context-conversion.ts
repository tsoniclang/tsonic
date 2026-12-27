const narrow:uint8=comptime(254+1);
const min:int32=comptime(-(2147483648));
const zero:float64=comptime(-0.0);
const label=comptime(ok ? "present" : "absent");
const nested=comptime(comptime(float32(3)) === float32(3));
const missing=comptime(null);
const ok:boolean=comptime(later);
const later=true;
export function value():int32{const x=1;const y=x+x;return comptime(y+y);}export function main(): void {}
export function readNarrow():uint8{return narrow;}
export function readMin():int32{return min;}
export function readZero():float64{return zero;}
export function readLabel():string{return label;}
export function readNested():boolean{return nested;}