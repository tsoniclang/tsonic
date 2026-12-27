class Point<T>{static [operators.add]<A>(left:Point<A>,right:A):int32{return 1;}}
        function sum<T>(point:Point<T>,amount:T):int32{return point+amount;}
        function run(value:Point<int32>):void{sum(value,1);}export function main(): void {}