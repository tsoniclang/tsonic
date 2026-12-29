function stop():never{throw new Error("x");}
export function run():int32{try{return (stop()?{v:1}:{v:2}).v;}catch{return 6;}}