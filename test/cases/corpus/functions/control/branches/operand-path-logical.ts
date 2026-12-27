function stop():never{throw new Error("x");}
export function run():int32{try{if(stop()&&true)return 2;}catch{return 7;}return 0;}