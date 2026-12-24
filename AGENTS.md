# SandyFront · Guía de trabajo

Comprueba la rama y el estado de Git antes de trabajar. El código actual prevalece si la documentación está desactualizada.

## Cómo colaborar

- Trabaja en español. Explica el resultado, cómo probarlo y qué queda sin verificar. Distingue las pruebas simuladas de un directo real.
- Si el usuario aprueba un lote de pruebas, completa el lote sin pedir aprobación tras cada caso.
- Deja las ideas adicionales como propuestas.
- Conserva la interfaz de Sandy Studio, sus componentes, el tema y la accesibilidad. Prefiere controles visuales con valores y unidades visibles. Mantén separados el estudio y el overlay público.

## Desarrollo

El proyecto declara Node 24 y Bun 1.5.0. Desde la raíz, con Bun disponible:

```sh
bun install --frozen-lockfile
bun run dev
```

En otra terminal, selecciona las comprobaciones pertinentes:

```sh
bun run tsc --noEmit
bun run biome check src/components/Settings
bun run vitest run src/components/Settings src/api/autonomy.test.ts src/lib/autonomy.test.ts src/lib/autonomyOptions.test.ts
git diff --check
```

Usa `bun run test` para la suite completa. Usa solo Bun para gestionar dependencias. Revisa los cambios en `bun.lock` y evita mezclar actualizaciones de dependencias ajenas a la tarea. El script de desarrollo prepara los recursos de VAD. El cliente usa `NEXT_PUBLIC_API_URL` y por defecto apunta a `http://localhost:8000`.

## Frontera con SandyCore

- El servidor dispone de 1 GB de RAM. Conserva en el dispositivo el tracking, WebGPU y la inferencia local. Evita sondeos al modelo o llamadas adicionales de clasificación por cada turno.
- Verifica los contratos en SandyCore antes de cambiar campos persistidos. No des por hecho que el repositorio hermano está montado en la nube. Si falta, identifica qué validaciones requieren ambos proyectos.
- Usa la sesión de Clerk y los clientes de API existentes. Excluye secretos, URLs privadas, identificadores de sesión y recuerdos de los archivos exportables. No pegues credenciales en documentación, pruebas o registros.
