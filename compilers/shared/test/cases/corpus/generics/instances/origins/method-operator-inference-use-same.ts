
        class Box<T>{
            run<U>(x:U, op:(arg:U)=>U):void{}
            static [operators.add]<A>(b:Box<A>,op:(arg:A)=>A):int8{return 1;}
        }
        function identity(x:int8):int8{return x;}
        function use(box:Box<int8>,x:int8):void{
            box.run(x,identity);
            box+identity;
        }export function main(): void {}