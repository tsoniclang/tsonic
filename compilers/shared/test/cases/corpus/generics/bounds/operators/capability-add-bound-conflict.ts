import { Add } from "lang:capabilities";

type Conflict<T extends Add<T, int32> & Add<T, string>> = T;
