function switchIt():int32{let a:int32[2]=[2,7];a.exchange(0,1);return a[0];}
const k:int32=switchIt();
export function run():int32{return k;}