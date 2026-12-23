# SandyFront

[![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)](https://reactjs.org/) 
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/) 
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/) 
[![Axios](https://img.shields.io/badge/Axios-5A29E4?style=flat&logo=axios&logoColor=white)](https://axios-http.com/) 

---

[![YouTube](https://img.shields.io/badge/YouTube-FF0000?style=flat&logo=youtube&logoColor=white)](https://www.youtube.com/@shandrew) [![TikTok](https://img.shields.io/badge/TikTok-000000?style=flat&logo=tiktok&logoColor=white)](https://www.tiktok.com/@elshandrew)

---

SandyFront es una aplicación web moderna construida con Next.js para conectar de manera visual con [SandyCore](https://github.com/andrew001s/SandyCore). Este proyecto utiliza TailwindCSS para el diseño de estilos y Axios para realizar solicitudes HTTP. Además, incluye integración con Azure Speech Services para reconocimiento de voz y Fish Audio para síntesis de voz, configurados desde el panel interno de la app.

## Características

- **Next.js 15**: Framework React con renderizado del lado del servidor (SSR) y generación estática (SSG)
- **React + TypeScript**: Desarrollo moderno con tipado estático
- **TailwindCSS**: Framework de utilidades CSS para un diseño rápido y responsivo
- **Azure Speech Services**: Reconocimiento de voz avanzado
- **Fish Audio**: Síntesis de voz natural
- **WebSocket**: Comunicación en tiempo real
- **Axios**: Cliente HTTP para interactuar con APIs
- **Biome**: Herramienta de formateo y linting de código
- **Turbopack**: Compilador rápido y eficiente (en modo desarrollo)

## Requisitos previos

Asegúrate de tener instalados los siguientes programas:

- Node.js 24
- Bun 1.5.0 (único gestor de paquetes; usa solo `bun.lock`)
- Acceso a la configuración de Azure Speech Services y Fish Audio desde la app

## Instalación

1. Clona este repositorio:
   ```bash
   git clone https://github.com/andrew001s/SandyFront
   cd SandyFront
   ```

2. Instala las dependencias:
   ```bash
   bun install --frozen-lockfile
   ```

3. Crea un archivo .env y configura las siguientes variables:
   ```ini
     # URL de la API de Sandy Core
      NEXT_PUBLIC_API_URL="http://localhost:8000"
   ```

   El stream en tiempo real (`/stream` por SSE y `/ws` por WebSocket) se deriva de
   `NEXT_PUBLIC_API_URL`, así que no hace falta una variable aparte. Ambos endpoints
   requieren un token efímero: primero `GET /stream/token` con la sesión de Clerk, y
   luego se abre la conexión con `?token=...`. El token dura 300s y solo se valida al
   conectar, por lo que hay que pedir uno nuevo en cada intento de conexión.

## Scripts disponibles

- `bun run dev`: Inicia el servidor de desarrollo con Turbopack
- `bun run build`: Construye la aplicación para producción
- `bun run start`: Inicia el servidor de producción
- `bun run lint`: Ejecuta Biome para analizar el código
- `bun run format`: Formatea el código usando Biome

## Uso

1. Inicia el servidor de desarrollo:
   ```bash
   bun run dev
   ```

2. Abre tu navegador en http://localhost:3000

3. La interfaz proporciona:
   - Conexión con SandyCore
   - Reconocimiento de voz con Azure Speech
   - Síntesis de voz con Fish Audio
   - Chat en tiempo real
   - Control de estado del bot
   - Configuración de IA, Azure Speech y Fish Audio desde la UI

## Configuración de APIs

### Azure Speech Services
1. Crea una cuenta en [Azure Portal](https://portal.azure.com)
2. Crea un recurso de Speech Services
3. Obtén la clave y región de tu recurso
4. Configúralas en el panel de "Configuracion de IA" dentro de la app

### Fish Audio
1. Obtén una clave de API de Fish Audio
2. Configura la clave y el ID de voz en el panel de "Configuracion de IA" dentro de la app

## Validación manual de eventos PostHog (staging)

> Ejecutar únicamente en staging con la rama `feat/posthog-activation-events`. No hay despliegue ni pruebas automatizadas confirmadas. PostHog se habilitó en noviembre de 2026: no inferir ausencia de usuarios por falta de datos previos.

- [ ] **Inicio exitoso:** con el servicio detenido, iniciarlo desde el panel; comprobar **un** `vtuber_session_started` después de la confirmación.
- [ ] **Inicio fallido:** provocar un error controlado al iniciar; comprobar que **no** se emite `vtuber_session_started`.
- [ ] **Respuesta IA exitosa:** con servicio activo, hablar por el micrófono y obtener texto no vacío; comprobar `ai_response_succeeded` con `provider` y `mode` correctos.
- [ ] **Error IA:** usar una credencial inválida *solo en staging*; comprobar `ai_request_failed` y ausencia de `ai_response_succeeded` para ese intento.
- [ ] **Respuesta vacía:** simular un stream sin contenido; comprobar que no se emite `ai_response_succeeded`.
- [ ] **Error de TTS:** simular un fallo de síntesis de voz después de generar texto; verificar que el resultado analítico no confunda éxito de IA con éxito de voz. Documentar el comportamiento observado antes de aprobar.
- [ ] **Privacidad e identidad:** revisar propiedades en PostHog; no deben enviarse prompts, respuestas, credenciales ni datos personales; verificar asociación correcta con el usuario de prueba.
- [ ] **Duplicados y cobertura:** confirmar que no se cuentan dos arranques por un mismo inicio; revisar por separado Twitch, Kick, YouTube y flujos automáticos, aún no cubiertos íntegramente.
- [ ] **Monetización:** `support_checkout_started` es el checkout de Sandy Plus (pago único Ko-fi), **no** una suscripción. No dar por implementado `subscription_activated` hasta confirmar el pago recurrente en backend con deduplicación.

Abrir [PostHog Events](https://us.posthog.com/project/542743/events) y filtrar por nombre de evento, usuario y momento de la prueba. **No fusionar a `main` hasta completar las verificaciones relevantes y revisar los casos pendientes.**
