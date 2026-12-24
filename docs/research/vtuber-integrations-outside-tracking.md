# Ideas de integración para Sandy Studio fuera del tracking

Fecha: 2 de diciembre de 2026

Este documento recoge ideas de los repositorios compartidos para otras áreas del producto. Son oportunidades para evaluar; no implica que debamos integrar literalmente sus dependencias o código. Revisar licencia, mantenimiento, privacidad y costos por separado antes de adoptar cada pieza.

## Oportunidades

| Idea | Qué aportaría | Referencias | Prioridad sugerida |
|---|---|---|---|
| **Personaje IA configurable** | Perfil/persona editable, proveedores de LLM intercambiables, conversación con chat y reglas de seguridad configurables. | [AIRI](https://github.com/moeru-ai/airi), [Lobe Vidol](https://github.com/lobehub/lobe-vidol), [handcrafted-persona-engine](https://github.com/elevenyellow/handcrafted-persona-engine), [AI-Waifu-Vtuber](https://github.com/ardha27/AI-Waifu-Vtuber) | Alta como módulo opcional |
| **Voz modular** | Entrada de voz, detección de turnos, transcripción, TTS por proveedor, interrupción de voz y sincronización de boca/emoción. | [AIRI](https://github.com/moeru-ai/airi), [handcrafted-persona-engine](https://github.com/elevenyellow/handcrafted-persona-engine), [VTuber-Python-Unity](https://github.com/mmmmmm44/VTuber-Python-Unity) | Alta |
| **Memoria y contexto** | Preferencias del creador, memoria de conversación local/sincronizada, contexto por canal y controles para borrar/exportar datos. | [AIRI](https://github.com/moeru-ai/airi) | Media; requiere diseño de privacidad |
| **Animaciones, poses y escenario** | Biblioteca de poses/acciones, escenario y fondos, transiciones, baile importado y activación por hotkeys o eventos. | [Lobe Vidol](https://github.com/lobehub/lobe-vidol), [SystemAnimatorOnline](https://github.com/ButzYung/SystemAnimatorOnline) | Alta |
| **Interacciones del avatar** | Reacciones configurables al tocar zonas del modelo, comandos, mensajes, regalos y eventos de stream; gestos como disparadores de acciones. | [Lobe Vidol](https://github.com/lobehub/lobe-vidol), [VTube Studio Hand Tracking](https://github.com/DenchiSoft/VTubeStudio/wiki/Hand-Tracking), [AI-Waifu-Vtuber](https://github.com/ardha27/AI-Waifu-Vtuber) | Alta |
| **Salida de streaming** | Ventana transparente/overlay, subtítulos, salida virtual para OBS y capas de avatar/audio independientes. | [handcrafted-persona-engine](https://github.com/elevenyellow/handcrafted-persona-engine), [SystemAnimatorOnline](https://github.com/ButzYung/SystemAnimatorOnline), [VLiva](https://github.com/TamKungZ/VLiva) | Alta |
| **Conectores de comunidad** | Adaptadores separados para Twitch, YouTube, Discord y otras plataformas, con eventos convertidos a un formato común del personaje. | [AIRI](https://github.com/moeru-ai/airi), [AI-Waifu-Vtuber](https://github.com/ardha27/AI-Waifu-Vtuber) | Media |
| **Extensiones e integraciones de juego** | Plugins para comandos, herramientas, escenas y juegos; integraciones aisladas y permisos visibles para el usuario. | [AIRI](https://github.com/moeru-ai/airi) | Media/baja |
| **Editor de personaje y reacciones** | Configurar expresiones, animaciones, accesibilidad, respuestas táctiles y comportamiento por personaje, con vista previa. | [Lobe Vidol](https://github.com/lobehub/lobe-vidol), [handcrafted-persona-engine](https://github.com/elevenyellow/handcrafted-persona-engine) | Alta |
| **Grabación de movimiento** | Grabar una sesión de tracking, editarla y exportarla para reutilizarla como idle, escena o animación. | [SystemAnimatorOnline](https://github.com/ButzYung/SystemAnimatorOnline), [EasyMocap](https://github.com/zju3dv/EasyMocap) | Media |

## Arquitectura que encaja con Sandy Studio

1. **Capacidades opcionales:** mantener el estudio usable sin IA, sin nube y sin conectar cuentas. Activar por separado voz, personaje IA, conectores sociales y extensiones.
2. **Adaptadores:** normalizar proveedores de LLM, ASR, TTS y streaming detrás de interfaces comunes. Un fallo de voz o chat no debe detener el render del avatar.
3. **Perfil del personaje:** unir personalidad, voz, expresiones, acciones, límites y canales en un perfil portable, con vista previa antes de emitir.
4. **Eventos comunes:** traducir mensaje, follow, suscripción, comando, voz y gesto a eventos seguros y tipados que puedan disparar texto, expresión o animación.
5. **Local primero:** ofrecer proveedores locales donde sea viable, explicar uso/costo de servicios externos, pedir autorización por integración y ofrecer borrar/exportar historial.
6. **Salida OBS desacoplada:** que el avatar, subtítulos y alertas puedan usarse como fuentes separadas; prever transparencia y reenganche tras cerrar el panel de ajustes.

## Lectura rápida de los repositorios

- **AIRI:** buenas referencias de arquitectura web, paquetes compartidos, workers, plugins y canales de conversación. Sus funciones de voz, memoria y conectores se encuentran en etapas diferentes; comprobar estado antes de basar una decisión en una función marcada como trabajo en curso.
- **Lobe Vidol:** ideas de chat/video, proveedores múltiples, escenarios, poses, bailes VMD y reacciones táctiles del personaje.
- **handcrafted-persona-engine:** flujo integrado de ASR → LLM/persona → TTS → labios/emociones, subtítulos y salida OBS. Está dirigido a escritorio y requiere recursos NVIDIA altos; tomar los límites por subsistema, no replicar su runtime.
- **AI-Waifu-Vtuber:** referencia de integración de plataforma y chat de stream; conviene separar los conectores de la lógica de conversación.
- **VTuber-Python-Unity:** referencia pequeña de mirada, parpadeo y boca; el stack Unity/Python no encaja como dependencia del cliente web.
- **VLiva:** referencia de experiencia de reproductor Live2D para Linux; el repositorio lo describe como cerrado, por lo que puede servir para comparar flujos, no como base de código.
- **OpenVtuber:** referencia histórica de seguimiento facial monocular y conducción de avatar.
- **EasyMocap:** útil para estudiar captura offline y reconstrucción de movimiento; se sale del alcance de una experiencia inmediata de streaming en navegador.
- **WebCamCap:** captura con marcadores LED y proyecto sin mantenimiento; no aplica al flujo markerless actual.
- **Webcam-Motion-Detection-and-Recording:** ejemplo de eventos por movimiento con OpenCV, no de pose, dedos ni retarget de avatar.
- **hand-tracking-using-mediapipe:** prototipo educativo para visualizar landmarks de mano; el valor está en ideas de depuración y demostración.

## Secuencia sugerida

1. Mejorar tracking y retarget sin comprometer la salida actual.
2. Añadir perfiles de personaje y biblioteca de animaciones/escenas.
3. Crear eventos y conectores sociales con permisos independientes.
4. Añadir conversación IA con selección de proveedor, moderación y memoria opcional.
5. Expandir voz, plugins y salida OBS por etapas, con pruebas de rendimiento y privacidad.

## Avances en Sandy Studio

### Inicio de voz local

La prueba manual posterior al cambio `817d0d0` ya se realizó. La comparación de tiempos queda pendiente de recuperar el acceso a PostHog. La referencia anterior de cuatro turnos fue de 11,4 s hasta el primer texto y 18,4 s hasta el primer audio, medidos desde el inicio de la petición de IA, después de transcribir. Estos tiempos se solapan.

Para comparar, consultar `ai_voice_phase` en sesiones equivalentes con el mismo modelo y proveedor de voz. Comparar `llm_first_token` y `tts_first_audio` por separado. La duración de Whisper se registra en `stt_transcription`. No se requiere otra ronda de ajustes sin evidencia de una regresión.

### Otras integraciones

- El panel VRM incluye estilos rápidos de idle (natural, sutil y expresivo) y permite crear estilos personalizados.
- Los perfiles de personaje y los estilos idle personalizados se sincronizan por cuenta mediante SandyCore; los estilos idle locales existentes se migran al iniciar sesión.
- El contexto conversacional es opcional y temporal: se puede desactivar, exportar o borrar desde los ajustes de IA; no se persiste en la base de datos.
- Se añadió una fuente independiente de subtítulos para OBS. Recibe cada frase al comenzar su audio y usa la URL privada revocable del overlay; no depende de que el modelo del avatar esté visible.
- Las escenas VRM se sincronizan por cuenta con su cámara, fondo de color/preset e idle. Las escenas anteriores siguen siendo compatibles; los fondos de imagen permanecen locales hasta contar con almacenamiento de recursos.
- El dock permite detener voz globalmente. La cancelación aborta solicitudes TTS pendientes y evita que audio preparado antes de detener vuelva a iniciar.
