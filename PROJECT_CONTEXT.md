# Sandy Studio · Contexto para continuar en la nube

**Punto de partida** · Rama `feature/facial`. Base funcional documentada en [SandyFront abdd7e6](https://github.com/andrew001s/SandyFront/commit/abdd7e6) y [SandyCore 316b585](https://github.com/andrew001s/SandyCore/commit/316b585). Son referencias históricas, no instrucciones para volver a esos commits.

**Siguiente paso solicitado en el plan** · Refinar la historia 14 de perfiles completos con `/story`. Todavía no se han aprobado sus criterios ni su implementación. La historia 15 es posterior. La 11 quedó en revisión y no bloquea la 14.

## Abrir el trabajo en otra sesión

1. Selecciona la rama de trabajo en ambos repositorios. En el equipo original eran carpetas hermanas. En la nube comprueba los repositorios disponibles antes de usar rutas relativas.
2. Lee [AGENTS.md](AGENTS.md) y el [contexto de SandyCore](https://github.com/andrew001s/SandyCore/blob/feature/facial/PROJECT_CONTEXT.md). Este archivo conserva el estado aprobado aunque el backlog local está ignorado por Git.
3. Revisa los cambios posteriores a la base con `git log --oneline abdd7e6..HEAD`. No confundas código publicado en GitHub con un despliegue en producción.

Sandy Studio permite usar un avatar para streaming con o sin IA. El frontend es Next.js, React y TypeScript. SandyCore proporciona la API, la sincronización por cuenta y las integraciones con Twitch, Kick y YouTube. Clerk identifica al usuario. Supabase conserva los datos persistentes.

## Qué existe

| Área | Comportamiento y puntos de entrada |
| --- | --- |
| Estudio | `/avatar` admite PNGTuber, Live2D desde ZIP, LivLiv y VRM. Ver `src/containers/avatar`, `src/lib/avatar` y `src/lib/avatar2d`. El creador de widgets de chat pertenece a otro trabajo y quedó fuera de esta rama. |
| Tracking | Seguimiento local de rostro, brazos y manos, micrófono, calibración, espejo y vista privada. Se puede usar sin configurar IA. Cerrar el panel conserva el seguimiento. El reconocimiento de expresiones es opcional. |
| Voz y OBS | Detección de voz, interrupción, STT, síntesis y subtítulos integrados en el overlay. Mantener los marcadores internos de reacción fuera del audio y los subtítulos. Ver `Dictaphone.client.tsx`, `speechPipeline.ts` y `speechCaptionManager.ts`. |
| IA | Gemini y OpenRouter a través de SandyCore. WebGPU en el navegador y servidores locales compatibles como Ollama y LM Studio. La descarga y carga del modelo local condicionan el arranque de servicios. Ver `src/api/aiResponse.ts` y `src/lib/localBrowserAi.ts`. |

## Personalidad e IA · Estado de las historias

| Historia | Estado |
| --- | --- |
| 1–3 | Implementadas. Editor de identidad, historia, relaciones y gustos. Controles de sarcasmo, amabilidad, energía, humor, formalidad e iniciativa. Ejemplos de conversación e instrucciones propias. |
| 4 | Descartada. El proveedor y el modelo de IA se configuran globalmente, fuera del personaje. |
| 5–6 | Implementadas. Identidad y roles del chat, participación inteligente, menciones, tiempo entre respuestas y control de repeticiones. |
| 7 | Descartada. El historial temporal sigue siendo por cuenta. |
| 8–9 | Implementadas. Memoria permanente opcional compartida entre personajes de una cuenta. Gestor con búsqueda, filtros, edición, activación y eliminación. Pendiente verificar despliegue y aislamiento con cuentas reales. |
| 10–11 | La 10 se descartó. Se mantienen las reacciones puntuales. Revisar con el usuario si la 11, coherencia entre voz, expresiones y respuestas, sigue teniendo sentido sin estado emocional persistente. |
| 12–13 | Implementadas. Conversaciones autónomas y controles en directo. Falta validación real con proveedores de voz, micrófono y eventos de plataformas. |
| 14 | Pendiente de refinamiento. Gestión, duplicación, importación y exportación de perfiles completos. |
| 15 | Pendiente. Simular conversaciones, espectadores y acontecimientos antes de emitir. |

## Dónde probar las últimas mejoras

En **Configuración → Modelos IA**, abre **Memoria permanente**. Los límites predeterminados de Free y Plus son 50/500 recuerdos por cuenta, 3/15 por espectador y 3/5 por respuesta. El servidor comunica los valores efectivos. Desactivar conserva la cuota ocupada. Eliminar libera espacio. Con memoria permanente activa, SandyCore procesa transcripciones incluso con IA local.

En **Conversaciones autónomas**, la función empieza apagada. Por defecto espera al menos 90 segundos de silencio, separa intervenciones por 5 minutos y se detiene tras una sin respuesta. Los controles permiten 15–600 segundos, 1–30 minutos y 1–3 intervenciones. La iniciativa baja puede alargar la espera. Con servicios activos, usa **Aplicar en directo**. Los demás ajustes siguen bloqueados.

Los eventos son opcionales y están apagados inicialmente. La reacción inmediata ya existía. La autonomía puede usar después la categoría del evento seleccionado más reciente durante 10 minutos. Evitar otro agradecimiento. La voz del streamer y las respuestas del chat tienen prioridad. Revisar `src/hooks/useAutonomy.ts`, `src/lib/autonomy.ts`, `src/lib/conversationActivity.ts` y `src/api/autonomousTurn.ts`.

## Historia 14 · Qué revisar primero

Ya se pueden guardar, aplicar y eliminar hasta 50 perfiles privados con personalidad, idioma, proveedor TTS y ajustes de voz. Guardar con el mismo nombre reemplaza el perfil. Importar una personalidad JSON es una operación distinta de importar un personaje completo.

- Revisar `src/lib/character-profiles.ts`, `src/components/Settings/SandyCoreConfigPanel.tsx`, `SettingsPanel.tsx`, `src/api/settings.ts` y el modelo de perfil en SandyCore.
- Inventariar qué datos de avatar, expresiones, escenas y recursos viven en el navegador. Acordar qué se puede transportar entre equipos y qué ocurre si falta el archivo de un modelo.
- Proponer compatibilidad con perfiles antiguos, duplicación, tratamiento de nombres repetidos y validación de archivos. No incluir credenciales, recuerdos ni datos privados de la máquina. La historia original mencionaba IA, pero la decisión posterior de la historia 4 mantiene global su configuración.
- Proponer criterios y límites antes de implementar. Si el alcance es demasiado grande, separar la gestión de perfiles de la portabilidad de recursos.

## Validación pendiente

La última selección de pruebas pasó en 124 casos de frontend y 154 de backend. Se usaron proveedores simulados. No equivale a verificar un directo ni la suite completa. En una ejecución anterior falló una expectativa sobre el enlace de Ko-fi en `SupportPurchaseButton.test.tsx`. Verificar el destino esperado antes de cambiarlo.

1. Confirmar la migración y el despliegue siguiendo la [guía de memoria](https://github.com/andrew001s/SandyCore/blob/feature/facial/docs/memoria-permanente.md).
2. Probar recuerdos con dos personajes y una segunda cuenta. Revisar persistencia, desactivación, edición y borrado.
3. Verificar interrupción por voz, eventos reales sin agradecimientos duplicados, naturalidad, rendimiento y consumo de IA. Comprobar escritorio, móvil y OBS con hardware real.

Referencias históricas: [auditoría inicial](docs/research/auditoria-personalidad-ia.md), [tracking](docs/research/tracking-stability-review.md) e [ideas fuera del tracking](docs/research/vtuber-integrations-outside-tracking.md). Las propuestas de investigación no son tareas aprobadas.
