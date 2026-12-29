function take(action:mut<()=>void>):void{action();}
export function run(flag:boolean):int32{
    let result:int32=0;
    take(() => {
        for(let step:uint32=0;step<2;step+=1){
            if(step>0){result=1; return;}
        }
        {result=2; return;}
    });
    {if(flag)return result;}
    
    return result+10;
}