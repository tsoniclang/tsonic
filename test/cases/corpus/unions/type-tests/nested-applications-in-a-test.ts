class Box<T>{}
type Wrap<T>=Box<T>;
function read(input:Box<Box<int32>>|Box<string>):boolean{return is<Wrap<Box<int32>>>(input);}
export function nested():boolean{return read(new Box<Box<int32>>());}
export function plain():boolean{return read(new Box<string>());}