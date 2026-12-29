function choose(op:(i:int32)=>int32):int32{return op(1);}
function choose(op:(b:boolean)=>boolean):boolean{return op(true);}
export function number():int32{return choose(input=>input+int32(1));}
export function truth():boolean{return choose(input=>!input);}
export function loop():int32{return choose(input=>{while(true){return input+int32(1);}});}
export function constant():boolean{return choose(input=>{return true;});}