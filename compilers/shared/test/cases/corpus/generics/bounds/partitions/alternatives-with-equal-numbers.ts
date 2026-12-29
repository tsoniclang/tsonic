type Either=int32|boolean|int32;
function classify(x:int32|boolean|float64):float64{if(is<boolean|Either>(x))return -1;return x;}
export function whole(x:int32):float64{return classify(x);}
export function fraction(x:float64):float64{return classify(x);}
export function truth(x:boolean):float64{return classify(x);}