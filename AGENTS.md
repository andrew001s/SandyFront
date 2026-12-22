# SandyFront · Guía de trabajo

Lee [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) antes de retomar una historia. Comprueba la rama, el estado de Git y los cambios posteriores a la referencia del documento. El código actual prevalece si la documentación está desactualizada.

## Cómo colaborar

- Trabaja en español. Explica el resultado, cómo probarlo y qué queda sin verificar. Distingue las pruebas simuladas de un directo real.
- Trabaja una historia por vez. Para el flujo solicitado por el usuario, lee [story](.agents/skills/story/SKILL.md) al refinar y [pair](.agents/skills/pair/SKILL.md) al implementar. Una historia aprobada fija el alcance. Si el usuario aprueba un lote de pruebas, completa el lote sin pedir aprobación tras cada caso.
- Cierra al cumplir los criterios. Deja las ideas adicionales como propuestas. No continúes automáticamente con otra historia.
- Conserva la interfaz de Sandy Studio, sus componentes, el tema y la accesibilidad. Prefiere controles visuales con valores y unidades visibles. Mantén separados el estudio y el overlay público.
- Actualiza el estado y los pendientes en PROJECT_CONTEXT.md al cerrar una historia. No dependas del historial de otro chat.

## Desarrollo

El proyecto declara Node 24 y pnpm 10.8.1. Desde la raíz, con pnpm disponible:

```sh
pnpm install
pnpm dev
```

En otra terminal, selecciona las comprobaciones pertinentes:

```sh
pnpm exec tsc --noEmit
pnpm exec biome check src/components/Settings
pnpm exec vitest run src/components/Settings src/api/autonomy.test.ts src/lib/autonomy.test.ts src/lib/autonomyOptions.test.ts
git diff --check
```

Usa `pnpm test` para la suite completa. Revisa los cambios en archivos de bloqueo y evita mezclar actualizaciones de dependencias ajenas a la tarea. El script de desarrollo prepara los recursos de VAD. El cliente usa `NEXT_PUBLIC_API_URL` y por defecto apunta a `http://localhost:8000`.

## Frontera con SandyCore

- El servidor dispone de 1 GB de RAM. Conserva en el dispositivo el tracking, WebGPU y la inferencia local. Evita sondeos al modelo o llamadas adicionales de clasificación por cada turno.
- Verifica los contratos en SandyCore antes de cambiar campos persistidos. No des por hecho que el repositorio hermano está montado en la nube. Si falta, identifica qué validaciones requieren ambos proyectos.
- Usa la sesión de Clerk y los clientes de API existentes. Excluye secretos, URLs privadas, identificadores de sesión y recuerdos de los archivos exportables. No pegues credenciales en documentación, pruebas o registros.
