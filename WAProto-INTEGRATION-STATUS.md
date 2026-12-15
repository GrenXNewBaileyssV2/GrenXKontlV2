# WAProto 2.3000.1058448691 — integración preparada

## Qué se cambió
- `WAProto/WAProto.proto` se sustituyó por el esquema suministrado `2.3000.1058448691`.
- Se conservó el esquema anterior en `WAProto/WAProto.proto.backup-2.3000.1056409569`.
- Se retuvo el campo de compatibilidad `Message.newsletterAdminProfileMessageV2 = 117`, porque la prueba existente `test/proto.test.mjs` lo exige.
- Se añadieron las declaraciones `LIDMigrationMapping` y `LIDMigrationMappingSyncPayload`, que el código de `lib/Utils/process-message.js` usa y que aparecen en el `WAProto/index.js` generado existente, pero no estaban en ninguno de los dos archivos `.proto` suministrados.
- Se agregó `scripts/regenerate-waproto-1058448691.sh` para generar `WAProto/index.js` y `WAProto/index.d.ts` y ejecutar las pruebas.

## IMPORTANTE: falta regenerar los archivos JavaScript/TypeScript
`WAProto/index.js` y `WAProto/index.d.ts` que vienen en este ZIP son los archivos generados anteriores. No deben considerarse sincronizados con el nuevo `.proto` hasta que se ejecute el script de regeneración.

En un equipo con acceso al registro npm:

```bash
npm install
bash scripts/regenerate-waproto-1058448691.sh
```

El script necesita `protobufjs-cli`, que ya está declarado en `devDependencies`.

## Hallazgos de compatibilidad
- Esquema del proyecto: `2.3000.1056409569` (7.771 líneas).
- Esquema suministrado: `2.3000.1058448691` (7.296 líneas).
- En las declaraciones raíz, hay 221 mensajes con nombre coincidente; 16 tienen diferencias en sus campos. No se detectaron colisiones de número de campo con tipo/nombre incompatibles entre esos mensajes raíz coincidentes.
- El esquema anterior contiene 76 declaraciones raíz de mensaje que no están en el nuevo esquema. Se conserva el original como respaldo para no perder esa referencia; no se mezclaron automáticamente porque podrían depender de tipos antiguos.
- El cambio de esquema no garantiza que WhatsApp acepte todos los mensajes. Aceptación del servidor también depende de la forma del payload, campos obligatorios, cifrado, sesión, JID, media upload, permisos y validación del servidor.

## Estado
Este ZIP es un paquete de integración preparado, no una compilación final probada. En el entorno de preparación, `npm install` no pudo descargar dependencias por fallo DNS hacia `registry.npmjs.org`; por eso `index.js` y `index.d.ts` no pudieron regenerarse ni ejecutarse las pruebas aquí.
