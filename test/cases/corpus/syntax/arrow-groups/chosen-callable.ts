function accept(callback:(value:int32)=>int32):int32{return callback(4);}
function twice(value:int32):int32{return value*2;}
function pick(flag:boolean,first:(value:int32)=>int32):int32{return accept(flag?(first):other=>other);}
export function run(flag:boolean):int32{return pick(flag,twice);}