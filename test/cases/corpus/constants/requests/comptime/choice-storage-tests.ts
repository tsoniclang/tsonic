function f(b:boolean):int32{if(is<int32>(copy(b?1:null)))return 1;if(copy(b?1:null)===null)return 2;return 3;}
export function run():int32{return comptime(f(true))*10+comptime(f(false));}