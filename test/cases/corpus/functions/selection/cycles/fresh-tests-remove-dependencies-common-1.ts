class Cell{value:int32|null;constructor(value:int32|null){this.value=value;}}function step(value:int32,dst:mut<Cell>):void{dst.value=null;}function step(value:int32|null,dst:Cell):void{}function run(a:mut<Cell>,b:mut<Cell>,n:uint32):void{
        if(a.value===null||b.value===null)return;
        for(let i:uint32=0;i<n;i+=1){if(a.value!==null)step(a.value,b);if(b.value!==null)step(b.value,a)}
    }export function main(): void {}