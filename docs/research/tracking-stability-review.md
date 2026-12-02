# Revisión del tracking facial, corporal y de manos

Fecha: 2 de diciembre de 2026

## Estado actual en Sandy Studio

- La cámara entrega cuadros de 640 × 480 a un Worker. El Worker ejecuta MediaPipe Face Landmarker a 30 Hz, Pose Landmarker Lite a 15 Hz y Hand Landmarker a 24 Hz, en una sola cola.
- El Worker suaviza coordenadas con One Euro (`minCutoff 1.2`, `beta 0.05`). La cara vuelve a filtrarse en `FaceTrackingProcessor`; la pose de brazos recibe un suavizado adicional del rig.
- El rig VRM consume coordenadas de imagen para resolver brazos y dedos. El Worker calcula `poseWorld`, pero `VrmViewer` no lo usa.

## Hallazgos que explican la inestabilidad

1. **Identidad temporal de las manos:** el filtro de landmarks se indexaba por el orden de detección (`hand-0`, `hand-1`). Si MediaPipe cambia el orden, el filtro de una mano mezcla la posición anterior de la otra. Se corrigió para filtrar por lado.
2. **Asociación mano-brazo intermitente:** pose corre a 15 Hz y manos a 24 Hz. Antes, solo se emparejaban muñecas cuando ambos resultados llegaban en el mismo cuadro; en el resto se recurría a handedness. Ahora se conserva la pose más reciente durante un máximo de 120 ms como respaldo si falta la etiqueta de lado de la mano.
3. **Las muestras llegan más lento que el render:** el render corre más rápido que las inferencias. Ahora el rig interpola suavemente las rotaciones de brazos y manos entre muestras y sostiene brevemente la última pose al perder una mano.
4. **El modelo de pose actual es Lite y 2D para el solver:** aunque MediaPipe entrega landmarks 3D en coordenadas de imagen y `worldLandmarks`, el rig usa direcciones calculadas a partir de landmarks de imagen. La profundidad y las limitaciones de un solo punto de vista hacen ambiguas las poses cruzadas o parcialmente ocultas.
5. **La confianza no participaba en el rig:** ahora el filtro de landmarks reduce la velocidad de respuesta con `visibility` / `presence` baja y la pose del brazo pesa su confianza por articulación. En manos solo tenemos la confianza de handedness, no de calidad por dedo; se conserva como dato aparte y no se usa para descartar una mano visible.
6. **El diagnóstico era limitado:** ahora el panel muestra FPS e inferencia por módulo. Falta medir ruido por articulación, pérdida de detección y cambios de lado para separar errores de cámara, inferencia, filtro y retarget.

## Cambios ya aplicados en esta revisión

- La pose corporal reciente se conserva como respaldo para asociar manos y muñecas aunque las inferencias tengan frecuencias distintas; se descarta si supera 120 ms. La etiqueta de lado de MediaPipe tiene prioridad.
- El estado temporal de suavizado de cada mano se identifica por `left` / `right`, no por la posición variable en la lista de detecciones.
- Al desactivar módulos, se limpia su estado de filtro para que una activación posterior no herede muestras antiguas.
- Las coordenadas de imagen se filtran en unidades normalizadas antes de volver a píxeles; así el parámetro de velocidad de One Euro no deja pasar el ruido por tratar movimiento de muchos píxeles como velocidad enorme.
- El filtro adapta su corte a `visibility` / `presence`; expresiones faciales, mirada y rotación de cabeza reciben ajustes de suavizado más estables. La confianza de handedness queda separada de la confianza geométrica.
- Se conserva una respuesta de velocidad prudente en la pose corporal: aumentar el corte según la velocidad redujo el retraso, pero la última revisión visual mostró más inestabilidad, así que se volvió al beta anterior.
- El solver VRM evalúa hombro→codo y codo→muñeca por separado. Si pierde la muñeca, aún puede mover el brazo superior. Cada segmento mantiene la última rotación válida durante 120 ms; después deja actuar la pose relajada.
- Cada segmento usa histéresis de confianza: requiere 35% para engancharse y puede continuar hasta 25% antes de entrar en la retención. Esto evita alternar el seguimiento en cada cuadro cuando la confianza fluctúa cerca del umbral. El panel indica seguimiento parcial cuando hay segmentos utilizables aunque falten muñecas.
- El rig suaviza las rotaciones de dedos en cada fotograma y sostiene la última pose durante 120 ms antes de regresar gradualmente al reposo.
- El panel muestra FPS y milisegundos de inferencia de cara, brazos y manos, con frecuencia observada y no solo la frecuencia objetivo.
- El diagnóstico local opcional superpone puntos crudos sobre el esqueleto suavizado y muestra confianza por articulación, pérdidas acumuladas, cambios de etiqueta de mano, diferencia crudo-filtrado y RMS reciente por hombro/codo/muñeca y muñeca/punta del índice. Se adapta a la frecuencia real: usa una ventana de 250 ms si reúne 4 muestras; si no, amplía hasta 1 s con al menos 4 muestras en 350 ms. Muestra la duración usada. El RMS incluye jitter y movimiento; mantén la articulación quieta para interpretarlo como jitter. El interruptor reinicia sus ventanas y contadores; no persiste video ni coordenadas.

## Siguiente plan recomendado

### Prioridad 1: medir y estabilizar sin cambiar de modelo

- Diagnóstico implementado para la fuente MediaPipe local. Falta llevar el mismo contrato a futuros adaptadores de tracking y añadir una forma explícita de exportar métricas si se requiere compartir una sesión de depuración.
- Registrar clips de prueba cortos y repetibles: quietud, giro de cabeza, brazo individual, brazos cruzados, muñeca rotada, puño, dedos extendidos y oclusión. Comparar temblor durante quietud, latencia de respuesta, cambios de lado y tiempo de recuperación.
- El RMS de 500 ms es una estimación de variación local, no un benchmark universal: incluye el movimiento intencional de la persona si no mantiene la articulación quieta. Falta comparar sesiones repetibles de diferentes cámaras/modelos y medir latencia percentil 95 con clips controlados.
- Añadir controles de estabilidad con pocos modos comprensibles (respuesta rápida, equilibrada, estable) después de comparar latencia y ruido con clips reales.

### Prioridad 2: solver corporal y manos

- Evaluar `poseWorld` para estimar direcciones 3D relativas y el eje de profundidad. Mantener landmarks de imagen para asociación y depuración.
- Retargetear rotaciones relativas desde la pose de reposo de cada modelo, con límite anatómico y continuidad de codo. La estimación monocular no puede recuperar con precisión una articulación completamente oculta; en ese caso conservar la pose anterior.
- Para manos, derivar curl/extensión por ángulos entre falanges en el marco 3D local de la palma. El rig actual suaviza las orientaciones, pero aún las estima con vectores de imagen y esto es sensible al roll de la mano y a la perspectiva.
- Añadir confianza independiente por articulación de mano y comprobar izquierda/derecha con cámara normal y espejo. MediaPipe documenta que invertir horizontalmente la imagen invierte la handedness.

### Prioridad 3: comparar modelos y frecuencia

- El panel permite cambiar entre Pose Lite y Full sin reiniciar la cámara; al cambiar se recrea solo el módulo de pose. Falta comparar FPS, p95 de latencia, consumo y estabilidad en el hardware de Andre y al menos un equipo medio antes de elegir un nuevo valor predeterminado.
- Primera comparación observacional aportada por el usuario: con brazos abajo, ambos modelos dejan las muñecas con confianza muy baja; al levantar una mano, la muñeca correspondiente llega a confianza alta. Full no mejora de forma consistente ambos lados frente a Lite, así que Lite permanece como valor predeterminado hasta tener una comparación repetible con fps y encuadre iguales.
- No subir directamente pose a 24–30 Hz sin medir: las tareas corren secuencialmente en el mismo Worker y pueden retrasar cara y manos. Primero medir tiempo por modelo y decidir si conviene repartir Workers o balancear frecuencia.
- InstantHMR/MHR puede ser una referencia de mayor calidad 3D para el torso y los brazos, pero eleva el costo de CPU y la licencia de sus pesos exige revisión antes de incluirlo en un producto distribuido.
- Mantener MediaPipe como ruta rápida local; hacer un adaptador de fuente para comparar OpenSeeFace en cara, sin duplicar la lógica de retarget.

## Qué tomar de las referencias

- **XR Animator / SystemAnimatorOnline:** referencia principal de experiencia webcam → pose/avatar, modos de seguimiento, control de cámara y depuración. Estudiar su comportamiento; su licencia publicada es CC BY-NC-SA 4.0, así que no copiar código a Sandy Studio sin revisión compatible.
- **lightweight-cpu-vtuber-tracker:** separación de captura/inferencia/render, buffer de último cuadro, filtros One Euro por landmarks y huesos, confianza por articulación, mantener pose ante landmarks ausentes y métricas medidas. Sus resultados son de su propio equipo y no predicen el rendimiento de Sandy Studio.
- **VTube Studio Hand Tracking:** convertir gestos y dedos en parámetros reutilizables, incluir detectores de mano encontrada y hold temporal para gestos. La propia documentación advierte que su tracking de manos es experimental.
- **OpenSeeFace:** alternativa de CPU para una fuente facial intercambiable; evaluar la adaptación/licencia y la latencia antes de sustituir MediaPipe.
- **EasyMocap:** referencia de captura offline/multicámara y ajuste de cuerpo, no una dependencia apropiada para el tracking interactivo en navegador sin un estudio separado de tamaño, modelos y licencias.
- **WebCamCap:** usa marcadores LED activos y está descontinuado; no resuelve el escenario webcam markerless de Sandy.
- **hand-tracking-using-mediapipe** y **Webcam-Motion-Detection-and-Recording:** prototipos educativos. Pueden inspirar la visualización/debug y disparadores por movimiento, pero no son solvers de avatar listos para integrar.

## Referencias

- [MediaPipe Pose Landmarker: image/world landmarks, visibility y presence](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)
- [MediaPipe Hand Landmarker: landmarks, handedness y coordenadas de mano](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)
- [XR Animator / SystemAnimatorOnline](https://github.com/ButzYung/SystemAnimatorOnline)
- [lightweight-cpu-vtuber-tracker: diseño, filtros y precisión](https://github.com/GPA-N/lightweight-cpu-vtuber-tracker)
- [VTube Studio: Hand Tracking](https://github.com/DenchiSoft/VTubeStudio/wiki/Hand-Tracking)
- [OpenSeeFace](https://github.com/emilianavt/OpenSeeFace)
- [EasyMocap](https://github.com/zju3dv/EasyMocap)
- [WebCamCap](https://github.com/kaajo/WebCamCap)
- [MediaPipe hand-tracking example](https://github.com/Sousannah/hand-tracking-using-mediapipe)
- [Webcam motion detection example](https://github.com/arnediehm/Webcam-Motion-Detection-and-Recording)
