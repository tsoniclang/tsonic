class Cell{value:int32|null;constructor(value:int32|null){this.value=value;}}function step(value:int32,dst:mut<Cell>):void{dst.value=null;}function step(value:int32|null,dst:Cell):void{}function run(a:mut<Cell>,b:mut<Cell>,c:mut<Cell>,n:uint32):void{
        if(c.value===null||a.value===null||b.value===null)return;
        for(let i:uint32=0;i<n;i+=1){step(a.value,b);step(b.value,c);step(c.value,a);}
    }export function main(): void {}