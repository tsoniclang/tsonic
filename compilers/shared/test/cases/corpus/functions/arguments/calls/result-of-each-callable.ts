function run(f:(arg:boolean)=>boolean,flag:boolean):boolean{return f(flag);}
function invert(arg:boolean):boolean{return !arg;}
function keep(arg:boolean):boolean{return arg;}
export function first(flag:boolean):boolean{return run(invert,flag);}
export function second(flag:boolean):boolean{return run(keep,flag);}