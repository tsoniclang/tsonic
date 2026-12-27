function inc(value:int8):int8{return value+1;}
export function use(value:int16):int8{return (checked)(inc(int8(value - 1)) + 2);}