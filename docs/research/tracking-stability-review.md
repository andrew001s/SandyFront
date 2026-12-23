# Revisión del tracking facial, corporal y de manos

Fecha: 2 de diciembre de 2026

## Estado actual en Sandy Studio

- La cámara entrega cuadros de 640 × 480. MediaPipe Face Landmarker corre en un Worker dedicado (GPU con fallback a CPU); Pose Landmarker y Hand Landmarker usan Workers CPU independientes. Así cara, pose y manos no esperan en la misma cola; el fan-out copia el bitmap solo para los Workers que están libres.
- El Worker suaviza coordenadas con One Euro (`minCutoff 1.2`, `beta 0.05`). La cara vuelve a filtrarse en `FaceTrackingProcessor`; la pose de brazos recibe un suavizado adicional del rig.
- El rig VRM consume coordenadas de imagen para resolver brazos y dedos por defecto. El Worker también calcula `poseWorld`; el solver puede probar esas coordenadas espaciales con el switch experimental.

## Hallazgos que explican la inestabilidad

1. **Identidad temporal de las manos:** el filtro de landmarks se indexaba por el orden de detección (`hand-0`, `hand-1`). Si MediaPipe cambia el orden, el filtro de una mano mezcla la posición anterior de la otra. Se corrigió para filtrar por lado.
2. **Asociación mano-brazo intermitente:** pose corre a 15 Hz y manos a 24 Hz. Antes, solo se emparejaban muñecas cuando ambos resultados llegaban en el mismo cuadro; en el resto se recurría a handedness. Ahora se conserva la pose más reciente durante un máximo de 120 ms como respaldo si falta la etiqueta de lado de la mano.
3. **Las muestras llegan más lento que el render:** el render corre más rápido que las inferencias. Ahora el rig interpola suavemente las rotaciones de brazos y manos entre muestras y sostiene brevemente la última pose al perder una mano.
4. **El modelo de pose actual es Lite y 2D para el solver:** aunque MediaPipe entrega landmarks 3D en coordenadas de imagen y `worldLandmarks`, el rig usa direcciones calculadas a partir de landmarks de imagen. La profundidad y las limitaciones de un solo punto de vista hacen ambiguas las poses cruzadas o parcialmente ocultas.
5. **La confianza no participaba en el rig:** ahora el filtro de landmarks reduce la velocidad de respuesta con `visibility` / `presence` baja y la pose del brazo pesa su confianza por articulación. En manos solo tenemos la confianza de handedness, no de calidad por dedo; se conserva como dato aparte y no se usa para descartar una mano visible.
6. **El diagnóstico era limitado:** ahora el panel muestra FPS e inferencia por módulo. Falta medir ruido por articulación, pérdida de detección y cambios de lado para separar errores de cámara, inferencia, filtro y retarget.

## Cambios ya aplicados en esta revisión

- La pose corporal reciente se conserva durante 120 ms para asociar manos y muñecas aunque las inferencias tengan frecuencias distintas. Cuando la muñeca de pose está visible y cerca de una muñeca de mano, esa asociación de lado tiene prioridad sobre la etiqueta handedness; si no, se usa handedness y luego continuidad temporal.
- El estado temporal de suavizado de cada mano se identifica por `left` / `right`, no por la posición variable en la lista de detecciones.
- Al desactivar módulos, se limpia su estado de filtro para que una activación posterior no herede muestras antiguas.
- Las coordenadas de imagen se filtran en unidades normalizadas antes de volver a píxeles; así el parámetro de velocidad de One Euro no deja pasar el ruido por tratar movimiento de muchos píxeles como velocidad enorme.
- El filtro adapta su corte a `visibility` / `presence`; expresiones faciales, mirada y rotación de cabeza reciben ajustes de suavizado más estables. La confianza de handedness queda separada de la confianza geométrica.
- El Worker mantiene la identidad izquierda/derecha de cada mano cuando la muñeca sigue cerca de su posición anterior. Una asociación clara con la muñeca de pose puede corregir una etiqueta previa para que los dedos sigan el brazo levantado; sin asociación clara, conserva el lado temporal y registra conflictos en el diagnóstico. Una pérdida mayor de 300 ms permite inicializarlo otra vez.
- El usuario confirmó que la muñeca y los dedos ahora siguen el mismo brazo. El diagnóstico de estabilidad muestra RMS por muñeca y por la punta de cada dedo, además de la punta del índice que ya medía.
- Pose y manos ya no comparten el Worker CPU: cada una recibe cuadros y mantiene su propio ritmo de inferencia. La asociación de lado de manos recibe la pose más reciente por hasta 120 ms para conservar el acoplamiento brazo-muñeca-dedos. Esta separación puede aumentar memoria y carga simultánea de CPU; falta confirmar FPS y fluidez en el equipo del usuario antes de decidir si se queda como configuración predeterminada.
- Se conserva una respuesta de velocidad prudente en la pose corporal: aumentar el corte según la velocidad redujo el retraso, pero la última revisión visual mostró más inestabilidad, así que se volvió al beta anterior.
- El solver VRM evalúa hombro→codo y codo→muñeca por separado. Si pierde la muñeca, aún puede mover el brazo superior. Cada segmento sostiene la última rotación válida 280 ms y luego vuelve gradualmente a la pose relajada en 320 ms, para evitar saltos breves al acercarse o taparse.
- Cada segmento usa histéresis de confianza: requiere 35% para engancharse y puede continuar hasta 25% antes de entrar en la retención. Esto evita alternar el seguimiento en cada cuadro cuando la confianza fluctúa cerca del umbral. El panel indica seguimiento parcial cuando hay segmentos utilizables aunque falten muñecas.
- La interpolación de dirección de cada segmento ahora responde a la confianza del par de articulaciones: reduce el temblor con landmarks dudosos y aumenta la respuesta cuando el brazo está bien visible. Conserva el enganche inicial directo y la histéresis existente.
- El rig suaviza las rotaciones de dedos en cada fotograma y sostiene la última pose durante 120 ms antes de regresar gradualmente al reposo.
- Cada falange limita su desviación angular respecto a la falange anterior (PIP hasta 140°, DIP hasta 120°; pulgar hasta 115°). El límite recorta direcciones extremas de landmarks antes de rotar el hueso; requiere revisión visual con puño cerrado y mano abierta en distintos VRM.
- El panel muestra FPS y milisegundos de inferencia de cara, brazos y manos, con frecuencia observada y no solo la frecuencia objetivo.
- El diagnóstico local opcional superpone puntos crudos sobre el esqueleto suavizado y muestra confianza por articulación, pérdidas acumuladas, cambios de etiqueta de mano, diferencia crudo-filtrado y RMS reciente por hombro/codo/muñeca y muñeca/punta del índice. Se adapta a la frecuencia real: usa una ventana de 250 ms si reúne 4 muestras; si no, amplía hasta 1 s con al menos 4 muestras en 350 ms. Muestra la duración usada. El RMS incluye jitter y movimiento; mantén la articulación quieta para interpretarlo como jitter. El interruptor reinicia sus ventanas y contadores; no persiste video ni coordenadas. El log guarda además el número de landmarks faciales y si hubo detección; la confianza de puntos faciales por sí sola puede ser cero aunque existan landmarks.
- El diagnóstico permite etiquetar cada intervalo como sin marcar, reposo, giro de cabeza, brazo izquierdo/derecho, ambos brazos, mano abierta, puño u oclusión parcial. Las muestras empiezan sin marcar para no confundir una fase olvidada con reposo; cada muestra local guarda la etiqueta elegida para poder comparar RMS por pose.
- El rig puede recibir los `poseWorld` filtrados (metros, origen en el punto medio de las caderas) por el canal de sincronización entre ventanas. El solver espacial quedó como predeterminado después de que el usuario confirmara una mejora visible; el switch permite comparar y regresar al solver de coordenadas de imagen. Si faltan puntos espaciales, el rig cae automáticamente al solver de imagen.
- Los vectores de dedos ahora se convierten al marco local de la palma detectada y se reconstruyen sobre la base de la palma del VRM ya suavizada. Esto evita orientar cada dedo directamente con la cámara mientras la palma sigue una rotación temporal distinta.

## Siguiente plan recomendado

### Prioridad 1: medir y estabilizar sin cambiar de modelo

- Diagnóstico implementado para la fuente MediaPipe local. Falta llevar el mismo contrato a futuros adaptadores de tracking y añadir una forma explícita de exportar métricas si se requiere compartir una sesión de depuración.
- Registrar clips de prueba cortos y repetibles: quietud, giro de cabeza, brazo individual, brazos cruzados, muñeca rotada, puño, dedos extendidos y oclusión. Comparar temblor durante quietud, latencia de respuesta, cambios de lado y tiempo de recuperación.
- El RMS de 500 ms es una estimación de variación local, no un benchmark universal: incluye el movimiento intencional de la persona si no mantiene la articulación quieta. Falta comparar sesiones repetibles de diferentes cámaras/modelos y medir latencia percentil 95 con clips controlados.
- Añadir controles de estabilidad con pocos modos comprensibles (respuesta rápida, equilibrada, estable) después de comparar latencia y ruido con clips reales.

### Prioridad 2: solver corporal y manos

- Seguir comparando el solver `poseWorld` con el solver de imagen usando la misma cámara y secuencias repetibles. El usuario reporta mejor seguimiento con el solver 3D; falta conservar mediciones de quietud, brazo individual, acercamiento y oclusión antes de fijar conclusiones de calidad.
- Retargetear rotaciones relativas desde la pose de reposo de cada modelo, con límite anatómico y continuidad de codo. La estimación monocular no puede recuperar con precisión una articulación completamente oculta; en ese caso conservar la pose anterior.
- Para manos, medir curl/extensión en poses controladas y ajustar los límites de falanges por tipo de VRM. El marco local ya se usa para retarget de direcciones sobre la palma suavizada.
- Añadir confianza independiente por articulación de mano y comprobar izquierda/derecha con cámara normal y espejo. MediaPipe documenta que invertir horizontalmente la imagen invierte la handedness.

### Prioridad 3: comparar modelos y frecuencia

- El panel permite cambiar entre Pose Lite y Full sin reiniciar la cámara; al cambiar se recrea solo el módulo de pose. Falta comparar FPS, p95 de latencia, consumo y estabilidad en el hardware de Andre y al menos un equipo medio antes de elegir un nuevo valor predeterminado.
- Primera comparación observacional aportada por el usuario: con brazos abajo, ambos modelos dejan las muñecas con confianza muy baja; al levantar una mano, la muñeca correspondiente llega a confianza alta. Full no mejora de forma consistente ambos lados frente a Lite, así que Lite permanece como valor predeterminado hasta tener una comparación repetible con fps y encuadre iguales.
- Primera sesión tras separar los tres Workers (2 de diciembre de 2026): 70 muestras sin pérdidas registradas; FPS p50 de cara 22.8, pose 12.6 y manos 13.7, frente a 21.7 / 10.2 / 10.4 en la sesión previa. La inferencia mediana de manos sigue siendo la más costosa (~48 ms). El contador de reasignaciones de lado subió a 5 en los primeros segundos y luego quedó estable. Muñecas y puntas muestran RMS mediano mayor que hombros, pero la sesión contiene movimiento deliberado y no sirve para medir quietud ni ajustar filtros.
- Sesión siguiente: 38 muestras sin pérdidas registradas y todas marcadas como reposo; como la versión de la interfaz usada entonces tenía “En reposo” preseleccionado, no se puede confirmar que todas las muestras fueran quietas ni que se marcaran las fases de movimiento. La opción inicial ahora es “Sin marcar”; no usar esta sesión para calibrar filtros.
- Sesión por fases con la corrección del agregador (2 de diciembre): 206 muestras, 0 descartadas. Las 25 muestras de brazo izquierdo, 32 de brazo derecho y 33 de ambos brazos contienen métricas de pose; se confirma que la cobertura del diagnóstico ya no desaparece cuando un Worker omite una inferencia. Pose Lite se mantuvo cerca de 13.5–14.5 FPS en esas fases. La mano del lado esperado se etiquetó durante cada fase de brazo individual (19/25 y 16/32 detecciones; cero cambios de lado). Al mover ambos brazos hubo 17/33 muestras con mano detectada y hasta 4 reasignaciones; mano abierta/puño registraron 17/28 y 20/26 detecciones. El RMS de muñeca derecha tiene picos altos (p90 69 px en brazo derecho y 46 px con ambos brazos), concentrados en transiciones; no usar ese percentil para subir el suavizado sin una captura quieta. Esta sesión valida la cobertura y asociación de lado en movimientos individuales, pero no cierra la medición de jitter estacionario ni la comparación Lite/Full.
- Segunda repetición por fases (2 de diciembre): el usuario seleccionó Full; el log contiene 245 muestras y 0 descartes, pero etiquetó todas como Lite porque el callback de captura conservaba el estado React de cuando se inició la cámara. Se corrigió el diagnóstico para registrar el modelo reportado por el Worker de pose en cada frame. Hasta la muestra disponible, Full corre a ~13.1 FPS en las fases de brazos, con inferencia mediana global de 39.6 ms. Las medianas de RMS de muñeca en las fases activas fueron menores que en la primera sesión Lite, aunque los gestos no son idénticos y el registro no permite una comparación controlada. La detección de mano fue 33/35, 30/39 y 27/38 muestras en las fases de brazo izquierdo, derecho y ambos brazos. Tratarlo como indicio favorable de Full, no como benchmark concluyente.
- Se probó subir de 0.25 a 0.4 el umbral para mantener un segmento de brazo ya adquirido, pero el usuario volvió a notar una afectación en la otra mano; se revirtió a 0.25. La sesión breve inicial no tenía fases ni métricas articulares. Después se instrumentó y repitió brazo derecho: 39 muestras con pose/manos, 21 detecciones y 0 cambios temporales de lado. En 19/21 detecciones la etiqueta y la muñeca confirmaron lado derecho; el cambio a lado izquierdo ocurre solo al aplicar el espejo solicitado. No aumentar filtros de confianza sin evidencia nueva de swaps en modo no espejado.
- La siguiente traza aislada confirmó la asignación: en la fase `right-arm` hubo 21 detecciones; 19 quedaron asociadas al lado derecho antes de aplicar espejo y luego se enviaron al lado anatómico izquierdo del rig por `Espejo corporal`. El usuario prefiere el espejo activado, así que se conserva como valor inicial y el control aclara que refleja ambos lados. El filtro de confianza permanece en su umbral previo.
- El retorno ante oclusión breve se ajustó en el solver: mantiene la última rotación del segmento 280 ms y después interpola hacia la pose relajada durante 320 ms. El usuario confirmó que al cubrirse el hombro el brazo vuelve suavemente; la validación visual queda cerrada.
- Prueba de oclusión con la mano cubriendo el hombro: 59 muestras de fase, sin frames descartados y 34 detecciones de mano. Hubo 4 desacuerdos entre handedness y pose con confianza de handedness ≥0.85, mientras la pose se acercaba al lado opuesto; el contador acumuló 8 cambios de lado. Se ajustó la asociación para priorizar una etiqueta de mano confiable cuando contradice esa pose ambigua; si la confianza cae, conserva continuidad temporal. Falta validar este cambio con la misma oclusión.
- Repetición de la oclusión tras el ajuste: 61 muestras, 0 descartadas, 30 detecciones de mano y 0 cambios de lado. Hubo un desacuerdo con confianza alta; la identidad detectada prevaleció y el rig recibió el lado reflejado esperado. El RMS alto de muñeca corresponde al movimiento de cubrir/destapar, no a una medición quieta. La asignación bajo oclusión queda validada; el retardo visual del solver requiere valoración del movimiento renderizado.
- En esa sesión, abrir y cerrar la mano se distinguió claramente (ángulos medianos de dedos extendidos ~6–8° frente a ~57–94° en puño), y el RMS de puntas quedó bajo mientras sostenías ambas poses (~0.6–1.5 px). La asociación se estabilizó después de las cinco correcciones iniciales. El seguimiento corporal izquierdo aparece confiable al alzar ese brazo; los datos del brazo derecho no son suficientes por la pérdida de diagnósticos descrita arriba.
- Tras separar cara, pose y manos, comparar FPS, latencia y estabilidad de cada módulo con las mismas poses; si la carga del tercer Worker reduce la fluidez general, volver a compartir el Worker de pose/manos en equipos limitados.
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

## Registro local de diagnóstico

Al activar **Diagnóstico local** durante desarrollo, Sandy escribe automáticamente la sesión más reciente en `docs/research/tracking-session-latest.json`. El archivo incluye métricas de rendimiento, pérdidas, confianza, estabilidad y asociación de manos, además de ángulos entre falanges; excluye video, imágenes, audio y coordenadas de landmarks. Para el RMS de manos se usan los puntos de una mano ya detectada, sin visibilidad por punto. Se conservan como máximo 1200 muestras y el archivo está excluido de Git para evitar compartir accidentalmente sesiones locales. La ruta de escritura solo responde en `bun run dev`; en producción no está disponible.

Si se requiere revisar una sesión, Codex puede leer directamente ese archivo del workspace en vez de pedir que se adjunte manualmente.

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
