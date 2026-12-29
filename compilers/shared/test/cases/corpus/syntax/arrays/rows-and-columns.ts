type Row = int32[3];
function rows(a: int32[2][3]): void {}
function pairs(a: (int32[2])[3]): void {}
export function run(a: Row[2], b: int32[2][3], c: (int32[2])[3], d: int32[3][2]): void { rows(a); rows(b); pairs(c); pairs(d); }