function choose(op:(i:int32)=>int32):int32{return op(1);}
function choose(op:(b:boolean)=>boolean):boolean{return op(true);}
function yes():boolean{return true;}
function use():int32{return choose(x=>{if(comptime(yes()))return x+int32(1);});}
export function run():int32{return use();}