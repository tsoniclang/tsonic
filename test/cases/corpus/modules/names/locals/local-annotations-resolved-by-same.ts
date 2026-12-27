type Byte = uint8;
        function echo(value:Byte):Byte{return value;}
        function id<T>(thing:T):void { let empty:T; }
        export function read():Byte{
            const call:(item:Byte)=>Byte=echo;
            const int32:Byte=253+1;
            return call(int32);
        }export function main(): void {}