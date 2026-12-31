namespace Tsonic.Runtime;

internal ref struct Ref<T>(ref readonly T at) { public ref readonly T At = ref at; }
