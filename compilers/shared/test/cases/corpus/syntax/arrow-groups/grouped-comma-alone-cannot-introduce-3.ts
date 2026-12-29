function consume(callback:(left:int32,right:boolean)=>int32):void{}
        export function main():void{ consume((left, right:boolean,) => left); }