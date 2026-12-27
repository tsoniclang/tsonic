class Box<T extends ImplicitlyCopyable>{field:T|null;constructor(v:T|null){this.field=v;}}
function get<T extends ImplicitlyCopyable>(x:Box<T>,fallback:T):origins<T,x|fallback>{if(x.field===null)return fallback;return x.field;}
export function number(v:int32|null):int32{return get(new Box<int32>(v),3);}
export function truth(v:boolean|null):boolean{return get(new Box<boolean>(v),true);}