function narrow<T extends ImplicitlyCopyable>(left:T,right:T):boolean{return is<uint8>(right);}
export function run(value:uint8):boolean{return narrow(value,255);}