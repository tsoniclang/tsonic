function f(b:boolean):int32{if(is<int32>((b?1:null).clone()))return 1;if((b?1:null).clone()===null)return 2;return 3;}
export function run():int32{return comptime(f(true))*10+comptime(f(false));}