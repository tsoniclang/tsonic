function select(f:((n:int32)=>int32)|undefined):int32{return 1;}
function select(f:((n:int32)=>int32)):int32{return 2;}
function other(f:((n:int32)=>int32)|undefined):int32{return 3;}
function other(f:((b:boolean)=>boolean)):int32{return 4;}
export function run():int32{return select(x=>x)*10+other(x=>!x);}