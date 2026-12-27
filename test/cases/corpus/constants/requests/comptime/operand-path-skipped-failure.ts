function stop():never{throw new Error("stop");}
export function run():int32{return comptime(4??stop());}