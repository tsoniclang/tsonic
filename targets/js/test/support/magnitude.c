#include <limits.h>
#include <stdint.h>
#include <stdlib.h>
#include <node_api.h>

_Static_assert(INT_MAX == INT32_MAX && INT_MIN == INT32_MIN, "abs needs signed int32");

static napi_value magnitude(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value argv[1], result;
    int32_t value;
    if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok ||
        argc != 1 || napi_get_value_int32(env, argv[0], &value) != napi_ok || value == INT32_MIN) {
        napi_throw_range_error(env, NULL, "Invalid input to native abs");
        return NULL;
    }
    if (napi_create_int32(env, abs(value), &result) != napi_ok) return NULL;
    return result;
}

NAPI_MODULE_INIT() {
    napi_value fn;
    if (napi_create_function(env, "magnitude", NAPI_AUTO_LENGTH, magnitude, NULL, &fn) != napi_ok ||
        napi_set_named_property(env, exports, "magnitude", fn) != napi_ok) return NULL;
    return exports;
}
