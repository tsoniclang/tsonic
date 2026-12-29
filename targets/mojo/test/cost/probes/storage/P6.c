#define _GNU_SOURCE
#include <dlfcn.h>
#include <stddef.h>
static long n;
void *KGEN_CompilerRT_AlignedAlloc(size_t a,size_t s){ static void*(*r)(size_t,size_t); if(!r) r=dlsym(RTLD_NEXT,"KGEN_CompilerRT_AlignedAlloc"); __sync_fetch_and_add(&n,1); return r(a,s);} 
void KGEN_CompilerRT_AlignedFree(void*p){ static void(*r)(void*); if(!r) r=dlsym(RTLD_NEXT,"KGEN_CompilerRT_AlignedFree"); if(p) __sync_fetch_and_sub(&n,1); r(p);} 
long tsonic_blocks(void){ return n; }
