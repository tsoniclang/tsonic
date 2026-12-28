# @tsonic/platform-js

This package supplies `platform:` operations that shared Tsonic code
needs on the JavaScript target. It provides a streaming hash engine
through Node and reports zero GPU devices
because this target has no device execution backend.

Applications use the public library modules. The compiler selects this
package through `@tsonic/common`.
