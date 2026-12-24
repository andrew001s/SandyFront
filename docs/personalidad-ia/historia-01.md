# Historia 1 · Editor visual de personalidad

Aprobada e implementada. [Backlog aprobado](backlog.md).

Las siete pruebas de SandyFront y la prueba de instrucciones de SandyCore pasaron. El guardado se verificó con una cuenta simulada. Queda la revisión visual en escritorio y móvil y la comprobación con una cuenta y una conversación reales.

## Historia

Como streamer, quiero editar visualmente la identidad, historia, gustos, relaciones y forma de hablar de mi personaje para personalizarlo sin editar archivos JSON.

## Criterios de aceptación

- [x] Dado que todavía no tengo personalidad cargada, cuando abro Configuración → Personalidad, entonces puedo definir la identidad, historia, gustos, relaciones y forma de hablar desde el formulario sin importar archivos.
- [x] Dado que tengo un perfil guardado o importado, cuando lo aplico y cambio solo su tono, entonces veo el nuevo tono y se conservan sus demás datos, reglas e instrucciones.
- [ ] Dado que edité la personalidad, cuando guardo los ajustes y vuelvo a abrirlos desde mi cuenta, entonces veo los cambios y la siguiente conversación usa el perfil actualizado.

## Plan

- Organizar los campos existentes en identidad e historia, gustos, relaciones y forma de hablar.
- Permitir añadir y quitar relaciones, muletillas, frases frecuentes y modismos.
- Reflejar en el formulario el perfil activo, aplicado o importado y conservar los datos que no se editen.
- Usar el guardado de ajustes de la cuenta y comprobar la reapertura y el uso del perfil en la conversación.

## Fuera de alcance

- Controles graduados de rasgos, ejemplos de diálogo y editor de instrucciones avanzadas, previstos en las historias 2 y 3.
- Cambios de modelo, memoria, emociones, autonomía y simulador.
