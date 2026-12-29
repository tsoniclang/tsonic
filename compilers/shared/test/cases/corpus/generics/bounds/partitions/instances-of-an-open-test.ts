function project<T>(value:T|int32):int32{if(is<T>(value))return 0;return value;}
export function same(value:int32):int32{return project<int32>(value);}
export function other(value:int32):int32{return project<string>(value);}