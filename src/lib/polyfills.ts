// @meshsdk/core arrastra dependencias que asumen globals de Node. Este módulo
// se importa antes que Mesh (primer import de la isla) para completarlos.

import { Buffer } from "buffer";

const scope = globalThis as typeof globalThis & { Buffer?: typeof Buffer };

if (scope.Buffer === undefined) {
  scope.Buffer = Buffer;
}
