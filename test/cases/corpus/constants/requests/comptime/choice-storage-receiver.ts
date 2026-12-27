function f(b:boolean):int32{return (copy(b?"abc":null)??"z").startsWith("a")?3:1;}
export function run():int32{return comptime(f(false))*10+f(true);}