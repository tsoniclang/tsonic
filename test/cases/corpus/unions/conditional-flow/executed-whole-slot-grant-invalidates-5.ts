function clear(x:mut<int32|null>):boolean{x=null;return true;}
    function reset(x:mut<int32|null>):int32{x=null;return 0;}
    function abort(x:mut<int32|null>):never{x=null;return abort(x);}function choose(x:mut<int32|null>,y:mut<int32|null>,flag:boolean):int32{if(x!==null && clear(x) && is<int32>(x))return x;return 0;}export function main(): void {}