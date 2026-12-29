function use(callback:(input:int8)=>int8,value:int8):int8{return callback(value);}
export function assigned():int8{let callback:()=>int8;callback=()=>17;return callback();}
export function nested():int8{const factory:()=>()=>int8=()=>()=>17;return factory()();}
export function constructed(value:int8):int8{return use(input=>input+1,value);}