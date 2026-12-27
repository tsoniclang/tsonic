export function shift(distance:uint32):uint8{return (1+2)<<distance;}const shifted=shift(1);const other=uint8(3)<<(1+1);export function main(): void {}
export function readShifted():uint8{return shifted;}
export function readOther():uint8{return other;}