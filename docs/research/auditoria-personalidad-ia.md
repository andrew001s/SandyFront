# Personalidad e IA de Sandy Studio

Revisión de código del 17 de diciembre de 2026 en SandyFront y SandyCore. No se ejecutaron conversaciones ni se verificó el entorno de producción. Las rutas del backend parten de la raíz de SandyCore.

| Área | Capacidad observada | Brecha |
| --- | --- | --- |
| Identidad | La plantilla admite nombre, edad, nacionalidad, arquetipo, rasgos, estilo, relaciones, trasfondo, comida, música y reglas. SandyCore construye instrucciones con esos datos. | Falta editar el perfil visualmente y definir ejemplos, apodo y graduación de rasgos. Ver `src/lib/persona-profile.ts`, `src/components/Settings/SandyCoreConfigPanel.tsx` y `app/domain/prompts.py`. |
| Comportamiento | Hay selección de IA, instrucciones para voz y chat, contexto del canal y ajustes de generación en el navegador. | El perfil guardado no incluye proveedor de IA, modelo ni política de respuesta por rol. Ver `src/api/aiResponse.ts`, `src/lib/localAiPrompt.ts` y `src/workers/localBrowserAi.worker.ts`. |
| Memoria | El historial temporal admite consulta, exportación, desactivación y borrado. El proceso conserva hasta 10 entradas por cuenta y 256 historiales. | La clave del historial no distingue personajes. Al cambiar de perfil puede heredarse contexto. Reiniciar el proceso pierde el historial. No se encontró memoria duradera por espectador o canal. Ver `app/services/gemini.py`, `app/controllers/http/gemini_router.py` y `src/components/Settings/ConversationMemoryControls.tsx`. |
| Emoción | SandyCore admite nueve reacciones con filtros por avatar. El navegador corta la generación al detectar marcadores de reacción. | No se encontró un ánimo que evolucione entre turnos. El corte local descarta el marcador antes de poder aplicar esa emoción. Ver `app/domain/automatic_reactions.py`, `src/lib/localBrowserAi.ts` y `src/lib/avatar/reactionMappings.ts`. |
| Iniciativa | Existen disparadores de eventos y la entrada de voz puede interrumpir una respuesta. | No se identificó un control para iniciar conversaciones durante silencios y coordinar frecuencia, contexto y turnos del streamer. Ver `src/lib/avatar/vrmTriggerGraph.ts` y `src/components/Speech/Dictaphone.client.tsx`. |
| Perfiles y simulación | Se pueden guardar, aplicar y borrar perfiles de personalidad y voz. Existe prueba de personalidad en el navegador y simulación de reglas VRM. | Aplicar requiere guardar ajustes. El perfil no agrupa escena, avatar, expresiones ni IA. Las pruebas están separadas. Ver `src/lib/character-profiles.ts`, `app/models/client_settings_model.py`, `src/components/Settings/sections/AiProviderSection.tsx` y `src/containers/avatar/components/vrm/VrmStudioTriggersPanel.tsx`. |

## Decisiones que afectan al alcance

Mantener los perfiles existentes y su sincronización por cuenta. Conservar las credenciales y direcciones locales fuera de perfiles exportados. El modelo de navegador se ejecuta en el equipo del usuario y solicita contexto a SandyCore. La memoria persistente debe respetar el límite de 1 GB de RAM del servidor. Los recursos locales de un avatar o una escena pueden faltar en otro dispositivo aunque el perfil esté sincronizado.
