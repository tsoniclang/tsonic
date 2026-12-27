
        function run():void {
            const update: ((x:mut<int32>)=>void) | ((x:int32)=>void) = (value:mut<int32>)=>{value=1;};
            const pick: ((a:int32,b:int32)=>borrow<int32,a>) | ((a:int32,b:int32)=>borrow<int32,b>)
                = (left,right):borrow<int32,right>=>right;
        }export function main(): void {}