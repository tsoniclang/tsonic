class Example<T>{
    matches(value:T):boolean{return is<string>(value);}
    unused():void{}
}
function invoke(a:Example<string>, b:Example<int32>):void{
    a.matches("first");b.matches(42);a.matches("last");
}
type Domain=Example<int32>|Example<string>;export function main(): void {}