export function run(stop:int32):int32 {
    let x:int32|null=null;
    for(let i=0;i<5;i+=1){
        if(i===stop)break;
        if(x===null){x=i;continue;}
        x=x+i;
    }
    return x??-1;
}