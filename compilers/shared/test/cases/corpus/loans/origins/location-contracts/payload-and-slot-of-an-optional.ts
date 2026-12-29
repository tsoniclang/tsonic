function clear(v:mut<int32|null>):void{v=null;}
function inc(v:mut<int32>):void{v+=1;}
function edit(v:mut<int32>):mut<int32>{return v;}
export function payload(start:int32|null):int32{let v=start;if(v!==null)inc(v);return v??-1;}
export function whole(start:int32|null):int32{let v=start;if(v!==null)inc(v);clear(v);return v??-1;}
export function returned():int32{let x:int32=5;inc(edit(x));return x;}