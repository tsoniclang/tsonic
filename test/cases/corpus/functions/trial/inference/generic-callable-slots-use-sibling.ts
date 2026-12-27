
        function apply<T>(value:T, op:(arg:T)=>void):void{}
        function applyFirst<T>(op:(arg:T)=>void, value:T):void{}
        function only<T>(op:(arg:T)=>T):void{}
        function run(value:int8):void {
            apply(value, arg=>{});
            applyFirst(arg=>{}, value);
            apply<int8>(1, ((arg=>{})));
            apply(value, (arg:int8):void=>{});
            only((arg:int8)=>arg);
            only((arg):int8=>arg);
        }export function main(): void {}