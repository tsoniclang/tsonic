function read1(flag: boolean, a: boolean, b: () => never): int32 { let value: int32; if (flag) { if (a) value = 1; else return -2; } else { if (b()) return -3; else return -4; } return value; }
function stop():never{throw new Error("x");}
export function run():int32{try{read1(false,true,stop);}catch{return read1(true,true,stop)*10+read1(true,false,stop);}return 0;}