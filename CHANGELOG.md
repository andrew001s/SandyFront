# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [0.2.9](https://github.com/andrew001s/SandyFront/compare/76658f8...v0.2.9) (2026-12-24)

* TikTok LIVE (beta): vinculación de canales públicos, respuestas por voz y reacciones a regalos, combos y eventos sociales.
* Chat flotante con filtros para Twitch, TikTok, Kick y YouTube.
* Seguimiento facial local, calibración y ajustes de personalidad y memoria.
* Recorrido inicial personalizado, animaciones y comparación de Sandy Free y Plus en la portada.

### [0.2.8](https://github.com/andrew001s/SandyFront/compare/v0.2.7...v0.2.8) (2026-12-01)


### Features

* ✨ actualizar la URL de KOFI a la nueva dirección ([d1a5723](https://github.com/andrew001s/SandyFront/commit/d1a57232a95e70ebae0aa1fa41c43c7bbb92317b))
* ✨ actualizar la versión de noticias a 0.2.7 y mejorar el contenido del modal ([9cce008](https://github.com/andrew001s/SandyFront/commit/9cce008cb59c1de7a5bf8f1936c3d595dc2da8a9))
* ✨ agregar secciones sobre Ko-fi en la política de privacidad y términos del servicio ([00de9ca](https://github.com/andrew001s/SandyFront/commit/00de9ca3dcc622553aaa7ccf8a997b93bfe4ed5e))
* ✨ agregar soporte para la conexión en tiempo real de overlay y mejorar la sincronización ([704e22a](https://github.com/andrew001s/SandyFront/commit/704e22ab8a22f69efd18510c9659724e07547a0d))
* ✨ implementar transferencia de activos y mejorar la conexión en tiempo real para el overlay ([4ef156d](https://github.com/andrew001s/SandyFront/commit/4ef156deddf5422e90e2400ac1cfec2558faa494))
* ✨ integrar observabilidad de PostHog en la lógica de AI y mejorar la inicialización ([a6fc84f](https://github.com/andrew001s/SandyFront/commit/a6fc84f39b4f33f7d8257a0f8b1ba850e7560c2c))
* ✨ mejorar la gestión del estado de fondo y optimizar la inicialización del modelo Live2D ([99e4310](https://github.com/andrew001s/SandyFront/commit/99e4310eb3fe1c8dbd4fc147ff34f5683dded2e3))
* ✨ mejorar la inicialización de PostHog y simplificar el manejo de errores ([3564598](https://github.com/andrew001s/SandyFront/commit/35645982e1d4d41aa9f4903a74181eebd1477645))
* ✨ mejorar la lógica de colapso y la accesibilidad en el sidebar ([a288987](https://github.com/andrew001s/SandyFront/commit/a28898756bc44f2bf99823f1fa04b2abf34c6d7a))
* **analytics:** track successful AI responses and VTuber starts ([9f2a152](https://github.com/andrew001s/SandyFront/commit/9f2a152e96fd1fc05d086211c66531de3b88c7ca))
* **analytics:** track successful AI responses and VTuber starts ([ee5b587](https://github.com/andrew001s/SandyFront/commit/ee5b5875032b5a6095c33250d70b9b723c8d98a8))


### Bug Fixes

* 🐛 Implement code changes to enhance functionality and improve performance ([ce27594](https://github.com/andrew001s/SandyFront/commit/ce27594ddfd3ddcc649827c30ed00542e89671b5))
* harden PostHog activation instrumentation ([1955f45](https://github.com/andrew001s/SandyFront/commit/1955f4510e3fd69d2c67aaf724cbc3d24cdbeaa1))

### [0.2.7](https://github.com/andrew001s/SandyFront/compare/v0.2.2...v0.2.7) (2026-11-08)


### Features

* ✨ add 2D and 3D avatar rendering, management, and testing utilities ([60f7563](https://github.com/andrew001s/SandyFront/commit/60f756358be3ee8512b69ed8b89f8ce36d80a142))
* ✨ add 2D avatar canvas and components including live2d and pngtuber renderers ([b3b635e](https://github.com/andrew001s/SandyFront/commit/b3b635e1fd58fd3de73d16d6fa098b69a0745c45))
* ✨ add 2D avatar support with Live2D and PNGTuber renderers and studio panels ([5c5bfcf](https://github.com/andrew001s/SandyFront/commit/5c5bfcf0425ec5a3045c9a5879824d5e4b32fd55))
* ✨ add avatar 2d types, live2d renderer, settings panel, and manager implementation ([ece0879](https://github.com/andrew001s/SandyFront/commit/ece0879ebf3d704d24c0cc65b5322ee9daa3c6db))
* ✨ add avatar studio control deck, connection pages, and social integration components ([81d412e](https://github.com/andrew001s/SandyFront/commit/81d412e6b9b2bf1f1f850a6a406c7c8c3b4a5ca5))
* ✨ add dedicated blink sprite for 2D PngTuber avatar and handle stale sprite cache cleanup ([985cee2](https://github.com/andrew001s/SandyFront/commit/985cee2ad0713c5175538e590be89bfcf4dc3b3f))
* ✨ add emotion deletion functionality with confirmation dialog and tests ([5f234a0](https://github.com/andrew001s/SandyFront/commit/5f234a0aeac82483f804b4b03fd822ea8e28476f))
* ✨ add idle animation settings and controls for VRM avatars ([f4002c4](https://github.com/andrew001s/SandyFront/commit/f4002c4df05f5f930b816c80a9b7f2e5f4c5b055))
* ✨ add impeccable skills and design-taste-frontend agent configurations ([0e2b711](https://github.com/andrew001s/SandyFront/commit/0e2b711e6770004c0118a2430dc31eec737bd92c))
* ✨ add Live2dExpressionsPanel and integrate it into Avatar2dCanvas with tests ([80dc75b](https://github.com/andrew001s/SandyFront/commit/80dc75bfa6e7694a285c1a57a1cbcaa3a64b2036))
* ✨ add method to retrieve available facial expressions from VRM models with corresponding tests ([2e7381e](https://github.com/andrew001s/SandyFront/commit/2e7381eaad80f58ef7c96b50f57ef8e91eee8aed))
* ✨ add NewsModal component and useAvatar hook for version updates and 3D avatar integration ([68abe23](https://github.com/andrew001s/SandyFront/commit/68abe23573e5333767616090c6bb214987180666))
* ✨ add NewsModal component to showcase 3D avatar and VSeeFace integration updates ([9cb2381](https://github.com/andrew001s/SandyFront/commit/9cb2381a1e761fd31b17c7ea7b308f5806c67a8c))
* ✨ add official PNG character sprites for Sandy avatar ([3cafc70](https://github.com/andrew001s/SandyFront/commit/3cafc70e65cb9f5c353947c918d1889dd9bd6178))
* ✨ add PNG emotion sprites for Sandy avatar and update default sprites configuration ([0b91da9](https://github.com/andrew001s/SandyFront/commit/0b91da948c4b314ad302d3c8f64800946372c62c))
* ✨ add reactive store for managing Live2D model packages and blob URLs ([23b2b41](https://github.com/andrew001s/SandyFront/commit/23b2b419b93d570d8943ff4ef3f0065021ebab0b))
* ✨ add stream rewards configuration page and UI components ([3382280](https://github.com/andrew001s/SandyFront/commit/338228018cbdcced7cbc434425b1a63c18b4a031))
* ✨ add support for custom avatar 2d expressions and image uploads ([9aaff8a](https://github.com/andrew001s/SandyFront/commit/9aaff8a2b351063ef9ecaf76c610435df6e02fcb))
* ✨ add support for loading, parsing, and applying Live2D expression parameters and animations ([6a94cc5](https://github.com/andrew001s/SandyFront/commit/6a94cc5f0a16e378c099949fdf59f0c0b7a5d945))
* ✨ add tooltip support for text filter descriptions in VRM triggers panel ([cbef6aa](https://github.com/andrew001s/SandyFront/commit/cbef6aa1cca27e13f0a958c5cb4c21091b40210a))
* ✨ add VRM trigger graph and object spawning functionality ([f60f8d6](https://github.com/andrew001s/SandyFront/commit/f60f8d657437febbc94b11f5bfcbc2fb5525a13b))
* ✨ agregar archivo de registro de habilidades y configuración inicial ([b139ea8](https://github.com/andrew001s/SandyFront/commit/b139ea81c00b7e6a9ca92a499651429f899a172d))
* ✨ agregar funcionalidad de cierre al panel de características y ajustar pruebas relacionadas ([0173584](https://github.com/andrew001s/SandyFront/commit/0173584bac7aec2e863a0e1312dbc3b3bd6b37fc))
* ✨ agregar funcionalidad para canjear código de licencia de soporte ([53c74ab](https://github.com/andrew001s/SandyFront/commit/53c74ab23f0e59b483280afbaf1e87edb9e08cd6))
* ✨ agregar soporte de tooltip en los controles de StudioDock ([a443417](https://github.com/andrew001s/SandyFront/commit/a4434173c434bb66523d01b16c92751381aad87e))
* ✨ agregar soporte para canjear códigos de licencia y mejorar la experiencia de compra ([0f36c91](https://github.com/andrew001s/SandyFront/commit/0f36c9194719e8568c85df9e5fd68cc91013054b))
* ✨ agregar soporte para el alcance de reacciones automáticas ([739a02e](https://github.com/andrew001s/SandyFront/commit/739a02ed335f4de7cc79ad42c4c31c291df8e2bf))
* ✨ agregar soporte para establecer emociones y expresiones en pngtuber y live2d ([9ac5ece](https://github.com/andrew001s/SandyFront/commit/9ac5ece512bea92d835233ac5ae60b7f1bec9f1a))
* ✨ agregar soporte para la marca de agua de apoyo en los paneles de avatar 2D y 3D ([4b96976](https://github.com/andrew001s/SandyFront/commit/4b9697610195c7debf98612675d2253e5bea6b32))
* ✨ ajustar el tamaño del editor de expresiones en ([c15b192](https://github.com/andrew001s/SandyFront/commit/c15b19200caa7699c69e54de7717e646e7c2777d))
* ✨ ajustar estilo del icono en el panel de características ([e35b6a2](https://github.com/andrew001s/SandyFront/commit/e35b6a2d1d8cce771cf791fe50dd7f45123cf726))
* ✨ enhance avatar studio with trigger rules management and service controls ([6a63253](https://github.com/andrew001s/SandyFront/commit/6a632537a8cc9d91dc0e2ac88f52784bf49ae4b8))
* ✨ implement AI error handling in StreamChat and add Live2D model management ([d47973f](https://github.com/andrew001s/SandyFront/commit/d47973fe3f7d9f33d4ce44f8ba719c96a12f27ff))
* ✨ implement automatic reaction mappings for avatar expressions ([21cecb1](https://github.com/andrew001s/SandyFront/commit/21cecb12e83c499fbdfe1af96aa762314989da85))
* ✨ implement expression hotkeys context and related hooks ([ad16e8b](https://github.com/andrew001s/SandyFront/commit/ad16e8b269ea7cfd57b53279c9401f62ca660982))
* ✨ implement Live2D 2D avatar rendering container, hooks, lip sync manager, and tests ([bebbb27](https://github.com/andrew001s/SandyFront/commit/bebbb27aa35b953235a7c900f2dc7666c67d9e33))
* ✨ implement support purchase functionality and overlay key management ([28fc83f](https://github.com/andrew001s/SandyFront/commit/28fc83ffc7f4ce2300cce92b3b43657f0f5d3b05))
* ✨ mejorar accesibilidad y estilo en el componente AutomaticReactionsCard ([ebf6abf](https://github.com/andrew001s/SandyFront/commit/ebf6abf4248111cacdfb9afdab6b6452107bc627))
* ✨ mejorar el estilo y la accesibilidad del componente StudioDock ([4f5ba8c](https://github.com/andrew001s/SandyFront/commit/4f5ba8c4beb33058fbcd9e1fd452547957712f29))
* ✨ mejorar la sincronización de credenciales y permisos de soporte en overlays ([b56d454](https://github.com/andrew001s/SandyFront/commit/b56d4548864fbedee2141cb9168895e0e4f385a7))
* ✨ refactor software selection logic and improve emotion handling for avatars ([e673414](https://github.com/andrew001s/SandyFront/commit/e673414d1c10135166d40ba8c5540b9eb8e4f477))
* ✨ refactor useAvatar hook to remove VNyan client integration and improve emotion handling ([fb02210](https://github.com/andrew001s/SandyFront/commit/fb022107c00546bc06fe22a093cef70b1df46a82))
* ✨ update news modal for v0.2.6 avatar studio release ([b14cc4c](https://github.com/andrew001s/SandyFront/commit/b14cc4c3232ac6d61d4996f6d4fe668871cd3bc4))
* ✨enhance expression hotkey functionality with intensity support ([0414a74](https://github.com/andrew001s/SandyFront/commit/0414a747c6ce43d2c427c533e0ed7cd695b3bf4b))
* add 2D avatar settings panel, renderers, and agent workflow skills ([dc04d85](https://github.com/andrew001s/SandyFront/commit/dc04d855347c93d762fa0f1ed0ae7f8c230dda3e))
* add functionality to update and edit custom and default avatar expressions ([7e892f1](https://github.com/andrew001s/SandyFront/commit/7e892f1a1896dff796ea97fba2489922907a5b79))
* add LipSyncTest component for real-time avatar lip synchronization with Edge TTS ([0935a02](https://github.com/andrew001s/SandyFront/commit/0935a02683500a83235a1bb2b45b660b7e91295d))
* add Live2D Cubism Core runtime library ([dd2ad37](https://github.com/andrew001s/SandyFront/commit/dd2ad375aecfd407897d42e70fe198b6362fe158))
* **Avatar2dSettingsPanel:** ✨ add Avatar2dSettingsPanel component ([0e5f77c](https://github.com/andrew001s/SandyFront/commit/0e5f77cdd76120bba38eb0ccc867cd73b5e14928))
* **avatar:** add comprehensive VRM avatar management system with audio lip-sync and 3D controls ([d2da013](https://github.com/andrew001s/SandyFront/commit/d2da01376dd5b7df383d9c5d515387f913bfa205))
* **deploy:** add Dockerfile, compose and CI/CD workflow for DigitalOcean deployment ([ea0a3e5](https://github.com/andrew001s/SandyFront/commit/ea0a3e56c7d525a840624eb7c8dd81330b5b6974))
* initialize frontend application with core UI component ([ff88026](https://github.com/andrew001s/SandyFront/commit/ff8802650c1036184857509fef2eb3a663c79499))
* **landing:** ✨ implement landing page components, layout, and global styling for SandyFront ([f8df220](https://github.com/andrew001s/SandyFront/commit/f8df220dba97fec280baedb3673c2c936988a03e))
* **NewsModal:** ✨ update news modal for version 0.2.4 with custom command trigger banners ([fc5d485](https://github.com/andrew001s/SandyFront/commit/fc5d485157ad5a6ecc99b6e9a9727fbece3075da))
* **PngTuberRender:** ✨ implement 2D PNGTuber avatar renderer, lipsync, and avatar management hook ([08784a5](https://github.com/andrew001s/SandyFront/commit/08784a5385c4a41e8db88b1d83f3994e3ee9a195))
* **StudioDock:** ✨ add avatar studio dock and 2d avatar components with type definitions ([f733e0c](https://github.com/andrew001s/SandyFront/commit/f733e0cb3de795a15320cef52d0e32659d2aae3f))
* update news modal to version 0.2.5 with VRM 3D studio banner and release notes ([b45d4db](https://github.com/andrew001s/SandyFront/commit/b45d4db31b431baaf07849676ee39c8bafa34e7e))
* update sandy_surprised avatar image ([66920ab](https://github.com/andrew001s/SandyFront/commit/66920ab9d701a5ceb660b84cc6e43676af60a04f))


### Bug Fixes

* ♻️ remove empty deleted file ([12d45ef](https://github.com/andrew001s/SandyFront/commit/12d45eff2eb4f8eabf569f27b896741a590e86d2))
* 🐛 move Toaster component outside of main layout container in root layout ([40b37db](https://github.com/andrew001s/SandyFront/commit/40b37db8bf8613f815b5fc0aadc184341f099744))
* **middleware:** provide Clerk publishableKey fallback and fix Docker env loading ([c93a7f3](https://github.com/andrew001s/SandyFront/commit/c93a7f3e2e53218ee72e9c8295df05a4d039c01c))
* resolve lint errors breaking docker image build ([5b8f06f](https://github.com/andrew001s/SandyFront/commit/5b8f06f3506a9067be1d625aa19762c53c1aa441))
* **vrm:** 🐛 render channel emotes and remove broken gestures ([5e127e8](https://github.com/andrew001s/SandyFront/commit/5e127e832d5c17e248269e8d2a537d2ed02ab885))

### [0.2.6](https://github.com/andrew001s/SandyFront/compare/v0.2.5...v0.2.6) (2026-10-25)


### Features

* ✨ add 2D and 3D avatar rendering, management, and testing utilities ([60f7563](https://github.com/andrew001s/SandyFront/commit/60f756358be3ee8512b69ed8b89f8ce36d80a142))
* ✨ add 2D avatar canvas and components including live2d and pngtuber renderers ([b3b635e](https://github.com/andrew001s/SandyFront/commit/b3b635e1fd58fd3de73d16d6fa098b69a0745c45))
* ✨ add 2D avatar support with Live2D and PNGTuber renderers and studio panels ([5c5bfcf](https://github.com/andrew001s/SandyFront/commit/5c5bfcf0425ec5a3045c9a5879824d5e4b32fd55))
* ✨ add avatar 2d types, live2d renderer, settings panel, and manager implementation ([ece0879](https://github.com/andrew001s/SandyFront/commit/ece0879ebf3d704d24c0cc65b5322ee9daa3c6db))
* ✨ add dedicated blink sprite for 2D PngTuber avatar and handle stale sprite cache cleanup ([985cee2](https://github.com/andrew001s/SandyFront/commit/985cee2ad0713c5175538e590be89bfcf4dc3b3f))
* ✨ add emotion deletion functionality with confirmation dialog and tests ([5f234a0](https://github.com/andrew001s/SandyFront/commit/5f234a0aeac82483f804b4b03fd822ea8e28476f))
* ✨ add Live2dExpressionsPanel and integrate it into Avatar2dCanvas with tests ([80dc75b](https://github.com/andrew001s/SandyFront/commit/80dc75bfa6e7694a285c1a57a1cbcaa3a64b2036))
* ✨ add method to retrieve available facial expressions from VRM models with corresponding tests ([2e7381e](https://github.com/andrew001s/SandyFront/commit/2e7381eaad80f58ef7c96b50f57ef8e91eee8aed))
* ✨ add official PNG character sprites for Sandy avatar ([3cafc70](https://github.com/andrew001s/SandyFront/commit/3cafc70e65cb9f5c353947c918d1889dd9bd6178))
* ✨ add PNG emotion sprites for Sandy avatar and update default sprites configuration ([0b91da9](https://github.com/andrew001s/SandyFront/commit/0b91da948c4b314ad302d3c8f64800946372c62c))
* ✨ add support for custom avatar 2d expressions and image uploads ([9aaff8a](https://github.com/andrew001s/SandyFront/commit/9aaff8a2b351063ef9ecaf76c610435df6e02fcb))
* ✨ add support for loading, parsing, and applying Live2D expression parameters and animations ([6a94cc5](https://github.com/andrew001s/SandyFront/commit/6a94cc5f0a16e378c099949fdf59f0c0b7a5d945))
* ✨ implement Live2D 2D avatar rendering container, hooks, lip sync manager, and tests ([bebbb27](https://github.com/andrew001s/SandyFront/commit/bebbb27aa35b953235a7c900f2dc7666c67d9e33))
* ✨ update news modal for v0.2.6 avatar studio release ([b14cc4c](https://github.com/andrew001s/SandyFront/commit/b14cc4c3232ac6d61d4996f6d4fe668871cd3bc4))
* add 2D avatar settings panel, renderers, and agent workflow skills ([dc04d85](https://github.com/andrew001s/SandyFront/commit/dc04d855347c93d762fa0f1ed0ae7f8c230dda3e))
* add functionality to update and edit custom and default avatar expressions ([7e892f1](https://github.com/andrew001s/SandyFront/commit/7e892f1a1896dff796ea97fba2489922907a5b79))
* **Avatar2dSettingsPanel:** ✨ add Avatar2dSettingsPanel component ([0e5f77c](https://github.com/andrew001s/SandyFront/commit/0e5f77cdd76120bba38eb0ccc867cd73b5e14928))
* **PngTuberRender:** ✨ implement 2D PNGTuber avatar renderer, lipsync, and avatar management hook ([08784a5](https://github.com/andrew001s/SandyFront/commit/08784a5385c4a41e8db88b1d83f3994e3ee9a195))
* **StudioDock:** ✨ add avatar studio dock and 2d avatar components with type definitions ([f733e0c](https://github.com/andrew001s/SandyFront/commit/f733e0cb3de795a15320cef52d0e32659d2aae3f))
* update news modal to version 0.2.5 with VRM 3D studio banner and release notes ([b45d4db](https://github.com/andrew001s/SandyFront/commit/b45d4db31b431baaf07849676ee39c8bafa34e7e))
* update sandy_surprised avatar image ([66920ab](https://github.com/andrew001s/SandyFront/commit/66920ab9d701a5ceb660b84cc6e43676af60a04f))


### Bug Fixes

* ♻️ remove empty deleted file ([12d45ef](https://github.com/andrew001s/SandyFront/commit/12d45eff2eb4f8eabf569f27b896741a590e86d2))
* 🐛 move Toaster component outside of main layout container in root layout ([40b37db](https://github.com/andrew001s/SandyFront/commit/40b37db8bf8613f815b5fc0aadc184341f099744))

### [0.2.5](https://github.com/andrew001s/SandyFront/compare/v0.2.4...v0.2.5) (2026-10-23)


### Features

* ✨ add avatar studio control deck, connection pages, and social integration components ([81d412e](https://github.com/andrew001s/SandyFront/commit/81d412e6b9b2bf1f1f850a6a406c7c8c3b4a5ca5))
* ✨ add impeccable skills and design-taste-frontend agent configurations ([0e2b711](https://github.com/andrew001s/SandyFront/commit/0e2b711e6770004c0118a2430dc31eec737bd92c))
* ✨ add stream rewards configuration page and UI components ([3382280](https://github.com/andrew001s/SandyFront/commit/338228018cbdcced7cbc434425b1a63c18b4a031))
* add LipSyncTest component for real-time avatar lip synchronization with Edge TTS ([0935a02](https://github.com/andrew001s/SandyFront/commit/0935a02683500a83235a1bb2b45b660b7e91295d))
* **avatar:** add comprehensive VRM avatar management system with audio lip-sync and 3D controls ([d2da013](https://github.com/andrew001s/SandyFront/commit/d2da01376dd5b7df383d9c5d515387f913bfa205))
* initialize frontend application with core UI component ([ff88026](https://github.com/andrew001s/SandyFront/commit/ff8802650c1036184857509fef2eb3a663c79499))
* **landing:** ✨ implement landing page components, layout, and global styling for SandyFront ([f8df220](https://github.com/andrew001s/SandyFront/commit/f8df220dba97fec280baedb3673c2c936988a03e))

### [0.2.4](https://github.com/andrew001s/SandyFront/compare/v0.1.9...v0.2.4) (2026-10-22)


### Features

* ✨ add 3D VSeeFace avatar integration with VMC protocol support and OSC bridge ([24edc74](https://github.com/andrew001s/SandyFront/commit/24edc74b342ac7600f2f2d9a5894856cfb26ec7b))
* ✨ add avatar integration support for VSeeFace and VTubeStudio with OSC and lip-sync ([494d665](https://github.com/andrew001s/SandyFront/commit/494d665f667a3523f11922fe6354c54b061af00b))
* ✨ add Avatar3DEmotionsCard and AvatarConnectionCard components for avatar management ([27baf53](https://github.com/andrew001s/SandyFront/commit/27baf539530cf7f30379163276f9bf43bba23c46))
* ✨ add custom Railway feature flags client and maintenance mode middleware ([132449c](https://github.com/andrew001s/SandyFront/commit/132449c707d74b95e89f9feea421402b7d05c94b))
* ✨ add Edge TTS integration, news modal, feature flags, and 404 page ([906b240](https://github.com/andrew001s/SandyFront/commit/906b240608027776def6d0fccb16d161fb600df6))
* ✨ add Edge TTS module for speech synthesis ([ba3c5a0](https://github.com/andrew001s/SandyFront/commit/ba3c5a0555ea6f328b4c95459dd3813bb4d31a02))
* ✨ add Edge TTS WebSocket client for server-side speech synthesis ([80573ff](https://github.com/andrew001s/SandyFront/commit/80573ffadfa8aaeb7af9a05ddb37b41cb3cad2f9))
* ✨ add NewsModal component and useAvatar hook for version updates and 3D avatar integration ([68abe23](https://github.com/andrew001s/SandyFront/commit/68abe23573e5333767616090c6bb214987180666))
* ✨ add NewsModal component to showcase 3D avatar and VSeeFace integration updates ([9cb2381](https://github.com/andrew001s/SandyFront/commit/9cb2381a1e761fd31b17c7ea7b308f5806c67a8c))
* ✨ add version 0.2.0 news modal component ([a47ce06](https://github.com/andrew001s/SandyFront/commit/a47ce06752d95fee0e36a5446720dc2d035a9b35))
* ✨ implement comprehensive settings management system with TTS and STT configuration support ([dd708f5](https://github.com/andrew001s/SandyFront/commit/dd708f57d0a99b9a5d6c2f5e6dc2aac337239644))
* add API route for Edge TTS speech synthesis ([513f05e](https://github.com/andrew001s/SandyFront/commit/513f05ebcf8ffd9e6106656263aa1fc75423cbd8))
* add Avatar3DEmotionsCard component and useAvatar hook for VSeeFace and VTubeStudio integration ([c4012a3](https://github.com/andrew001s/SandyFront/commit/c4012a3f235f1d532a487a25d9a53d7fd1602cda))
* add LipSyncTest component for real-time Edge TTS and facial animation testing ([f3ef912](https://github.com/andrew001s/SandyFront/commit/f3ef912dfb938a41349ca97e4925961189c8ca59))
* **avatar:** add lip-sync controllers, Web Audio analyzers, and VSeeFace connection tools ([f76aecc](https://github.com/andrew001s/SandyFront/commit/f76aecc6558f36d9b5e7a822bda6f9b979ed911d))
* **deploy:** add Dockerfile, compose and CI/CD workflow for DigitalOcean deployment ([ea0a3e5](https://github.com/andrew001s/SandyFront/commit/ea0a3e56c7d525a840624eb7c8dd81330b5b6974))
* **NewsModal:** ✨ add NewsModal component to showcase release updates and community support links ([2a31250](https://github.com/andrew001s/SandyFront/commit/2a312503c28e8be6824107a36d4626d39734ee9e))
* **NewsModal:** ✨ update news modal for version 0.2.4 with custom command trigger banners ([fc5d485](https://github.com/andrew001s/SandyFront/commit/fc5d485157ad5a6ecc99b6e9a9727fbece3075da))
* **seo:** optimize keywords, metadata, and landing copy for 'vtuber con ia' ([f5409de](https://github.com/andrew001s/SandyFront/commit/f5409dec7828cdbe9c00c6169c383ea1b1e9f4f1))


### Bug Fixes

* **middleware:** provide Clerk publishableKey fallback and fix Docker env loading ([c93a7f3](https://github.com/andrew001s/SandyFront/commit/c93a7f3e2e53218ee72e9c8295df05a4d039c01c))
* resolve lint errors breaking docker image build ([5b8f06f](https://github.com/andrew001s/SandyFront/commit/5b8f06f3506a9067be1d625aa19762c53c1aa441))
* **speech:** add speech deduplication between streaming and SSE ([7362f63](https://github.com/andrew001s/SandyFront/commit/7362f638ec063d8ce0c538f9144de70aef9af9ee))

### [0.2.2](https://github.com/andrew001s/SandyFront/compare/v0.2.1...v0.2.2) (2026-10-17)


### Features

* ✨ add 3D VSeeFace avatar integration with VMC protocol support and OSC bridge ([24edc74](https://github.com/andrew001s/SandyFront/commit/24edc74b342ac7600f2f2d9a5894856cfb26ec7b))
* ✨ add avatar integration support for VSeeFace and VTubeStudio with OSC and lip-sync ([494d665](https://github.com/andrew001s/SandyFront/commit/494d665f667a3523f11922fe6354c54b061af00b))
* ✨ add Avatar3DEmotionsCard and AvatarConnectionCard components for avatar management ([27baf53](https://github.com/andrew001s/SandyFront/commit/27baf539530cf7f30379163276f9bf43bba23c46))
* ✨ add Edge TTS integration, news modal, feature flags, and 404 page ([906b240](https://github.com/andrew001s/SandyFront/commit/906b240608027776def6d0fccb16d161fb600df6))
* ✨ add Edge TTS module for speech synthesis ([ba3c5a0](https://github.com/andrew001s/SandyFront/commit/ba3c5a0555ea6f328b4c95459dd3813bb4d31a02))
* ✨ add Edge TTS WebSocket client for server-side speech synthesis ([80573ff](https://github.com/andrew001s/SandyFront/commit/80573ffadfa8aaeb7af9a05ddb37b41cb3cad2f9))
* add API route for Edge TTS speech synthesis ([513f05e](https://github.com/andrew001s/SandyFront/commit/513f05ebcf8ffd9e6106656263aa1fc75423cbd8))
* add Avatar3DEmotionsCard component and useAvatar hook for VSeeFace and VTubeStudio integration ([c4012a3](https://github.com/andrew001s/SandyFront/commit/c4012a3f235f1d532a487a25d9a53d7fd1602cda))
* add LipSyncTest component for real-time Edge TTS and facial animation testing ([f3ef912](https://github.com/andrew001s/SandyFront/commit/f3ef912dfb938a41349ca97e4925961189c8ca59))
* **avatar:** add lip-sync controllers, Web Audio analyzers, and VSeeFace connection tools ([f76aecc](https://github.com/andrew001s/SandyFront/commit/f76aecc6558f36d9b5e7a822bda6f9b979ed911d))
* **seo:** optimize keywords, metadata, and landing copy for 'vtuber con ia' ([f5409de](https://github.com/andrew001s/SandyFront/commit/f5409dec7828cdbe9c00c6169c383ea1b1e9f4f1))


### Bug Fixes

* **speech:** add speech deduplication between streaming and SSE ([7362f63](https://github.com/andrew001s/SandyFront/commit/7362f638ec063d8ce0c538f9144de70aef9af9ee))

### [0.2.1](https://github.com/andrew001s/SandyFront/compare/v0.1.9...v0.2.1) (2026-09-27)


### Features

* ✨ add custom Railway feature flags client and maintenance mode middleware ([132449c](https://github.com/andrew001s/SandyFront/commit/132449c707d74b95e89f9feea421402b7d05c94b))
* ✨ add version 0.2.0 news modal component ([a47ce06](https://github.com/andrew001s/SandyFront/commit/a47ce06752d95fee0e36a5446720dc2d035a9b35))
* ✨ implement comprehensive settings management system with TTS and STT configuration support ([dd708f5](https://github.com/andrew001s/SandyFront/commit/dd708f57d0a99b9a5d6c2f5e6dc2aac337239644))
* **NewsModal:** ✨ add NewsModal component to showcase release updates and community support links ([2a31250](https://github.com/andrew001s/SandyFront/commit/2a312503c28e8be6824107a36d4626d39734ee9e))

### [0.1.9](https://github.com/andrew001s/SandyFront/compare/v0.1.8...v0.1.9) (2026-09-05)


### Features

* ✨ actualizar la gestión del estado del servicio en Dictaphone para mejorar la activación del micrófono ([d8bf377](https://github.com/andrew001s/SandyFront/commit/d8bf37728bd539fc4157c8940ee53bf78cc6ef29))
* ✨ add Home dashboard layout with support card and latest features modal ([2be3827](https://github.com/andrew001s/SandyFront/commit/2be38276c1870767b124a00d6e38a089c58979a4))
* ✨ añadir clasificación y ejecución de órdenes locales en el modelo de IA ([4249bc6](https://github.com/andrew001s/SandyFront/commit/4249bc6403ae95962bf6859dbf3e7f01779f116a))
* ✨ añadir función de actualización del estado del servicio para mejorar la gestión del micrófono en Dictaphone ([2ef12b8](https://github.com/andrew001s/SandyFront/commit/2ef12b8822c4aa054c08e53eca09613ddbcd2c96))
* ✨ añadir opciones de longitud para el primer segmento en SentenceChunker ([fa4be75](https://github.com/andrew001s/SandyFront/commit/fa4be75b546e85689e61d8defba161f955ed6f6c))
* ✨ añadir página de recompensas y lógica para gestionar recompensas de Twitch y Kick ([2f322d3](https://github.com/andrew001s/SandyFront/commit/2f322d367b620be9cd2878373f7a000434e4c50e))
* ✨ añadir patrones remotos para static-cdn.jtvnw.net y files.kick.com ([bc82332](https://github.com/andrew001s/SandyFront/commit/bc82332cf9a079cc1ba8ed901146844b8edc44e6))
* ✨ añadir soporte para envíos parciales en sendRelayResult y mejorar la gestión de resultados en useLocalAiRelay ([20e4202](https://github.com/andrew001s/SandyFront/commit/20e42027d5fde77163e33ca8e6f633ed2bf2d16e))
* ✨ añadir tipos de estado de plataforma y actualizar la lógica de conexión en el servicio de Twitch ([ea937da](https://github.com/andrew001s/SandyFront/commit/ea937dac6fe1e3b5bc766480eeb9f949c3c2ec46))
* ✨ eliminar botón de inicio de sesión en la página de mantenimiento ([8b95faa](https://github.com/andrew001s/SandyFront/commit/8b95faa64af0ed96c355d23bd8f2a400e35c8557))
* ✨ eliminar dependencias no utilizadas de autenticación en ServiceStartCard y useTwitchAuth ([a385989](https://github.com/andrew001s/SandyFront/commit/a385989ea0daf9688f3b17506d2072e7f33eb715))
* ✨ implementar el hook useServiceStatus para gestionar el estado del servicio desde el backend ([8ae4d59](https://github.com/andrew001s/SandyFront/commit/8ae4d59428c51ae2249706cd058486cb1efdb4a7))
* ✨ implementar el hook useVoiceErrorReporter para gestionar errores de síntesis de voz ([9c7de12](https://github.com/andrew001s/SandyFront/commit/9c7de12f3c9ee01abe4a582cdbec778ccea425aa))
* ✨ implementar el manejo de peticiones de inferencia local y la gestión de resultados y errores ([073cd32](https://github.com/andrew001s/SandyFront/commit/073cd321eac4a5f3ecbbba6cd449853981f02573))
* ✨ implementar el relay de IA local y gestionar peticiones SSE ([0b2c163](https://github.com/andrew001s/SandyFront/commit/0b2c163f6fc9cbea1b8f71dde4df8a3cf375e625))
* ✨ mejorar el flujo de onboarding, añadiendo gestión remota y verificación de estado ([c916fc4](https://github.com/andrew001s/SandyFront/commit/c916fc4dfdfc459682da1fdff11c065f4d86b987))
* ✨ mejorar el manejo de errores al iniciar servicios, mostrando mensajes específicos del backend ([bc3db48](https://github.com/andrew001s/SandyFront/commit/bc3db485f355737fef585fc223577429d43ff50d))
* ✨ mejorar el manejo de errores y la solicitud de token en la API de Kick ([7b6f894](https://github.com/andrew001s/SandyFront/commit/7b6f894cffa6c101a226b4eb248acf288c3827aa))
* ✨ mejorar la gestión de errores en la función getVoiceSandy, añadiendo un manejo específico para configuración faltante ([eebd636](https://github.com/andrew001s/SandyFront/commit/eebd636e629649d35f119d3e99a54eca8669e3b0))
* ✨ mejorar la gestión de veredictos de moderación y clasificación en useLocalAiRelay ([23dee6c](https://github.com/andrew001s/SandyFront/commit/23dee6cc5de2841b10a6b9389cbf5ceef7443dee))
* ✨ mejorar la gestión del servicio de VTuber, incluyendo reconexión automática y manejo de errores de síntesis de voz ([935c1aa](https://github.com/andrew001s/SandyFront/commit/935c1aa850fde39faa44642929a03be517915625))
* ✨ optimizar el manejo de referencias en StreamChat para evitar pérdidas de mensajes en el stream SSE ([147ca43](https://github.com/andrew001s/SandyFront/commit/147ca43c10a9e00b8d54f8a1a817036cfa26c2b2))
* ✨ refactor el manejo de IA local, eliminando el relay y añadiendo soporte para la configuración de prompts ([8ea7a66](https://github.com/andrew001s/SandyFront/commit/8ea7a66f119d0e4d43871433fc5b2d6cf18bee2a))
* ✨ reorganizar el uso de hooks en SettingsPanel para cumplir con las reglas de React ([9d7a410](https://github.com/andrew001s/SandyFront/commit/9d7a4104de3a870f6045a1c01e178bba99dd8f14))
* ✨ reubicar el relay de IA local en DashboardShell y eliminar su instancia en AppProviders ([bbb01b0](https://github.com/andrew001s/SandyFront/commit/bbb01b09902777ae082d064090413877558b1e3b))
* ✨ simplificar la gestión del ciclo de vida del servicio y eliminar configuraciones innecesarias ([8626a25](https://github.com/andrew001s/SandyFront/commit/8626a252293af5e33330f5b7512293be1719c19f))
* **ai-local:** resolver las tareas de IA local en el navegador ([eae9c8a](https://github.com/andrew001s/SandyFront/commit/eae9c8a57d9e5b1a56279d770b0e553d8dcfbf81))
* implement YouTube account authentication, profile management, and integration card component ([4c39be2](https://github.com/andrew001s/SandyFront/commit/4c39be24e71bf0ee2d42be7251d4e7595171f526))
* integrate flags-sdk for maintenance mode and Vercel flags support ([73e2c22](https://github.com/andrew001s/SandyFront/commit/73e2c2203636dc0c55b611a9bc55c94f78436ad6))

### [0.1.8](https://github.com/andrew001s/SandyFront/compare/v0.1.5...v0.1.8) (2026-08-28)


### Features

* ✨ actualizar metadatos de SEO en las páginas de política de privacidad y términos de servicio ([de6e2e3](https://github.com/andrew001s/SandyFront/commit/de6e2e323025211c7715cfb9a62e0ad60790a30f))
* ✨ agregar carga de variables de entorno y mejorar la gestión de permisos en las acciones del servidor ([b492ddb](https://github.com/andrew001s/SandyFront/commit/b492ddb4709415d19ce83aee6e78c2f7ca58f806))
* ✨ agregar Google Tag Manager para mejorar el seguimiento de eventos ([cc80d81](https://github.com/andrew001s/SandyFront/commit/cc80d815a518a80ddbea31126638a28c8dd7da65))
* ✨ agregar integración de Microsoft Clarity para seguimiento de eventos ([8f6df2e](https://github.com/andrew001s/SandyFront/commit/8f6df2e21cb9bae2463080763db8a57a8452a838))
* ✨ agregar soporte para configuración de IA local y mejorar la gestión de ajustes ([c16f5f5](https://github.com/andrew001s/SandyFront/commit/c16f5f56044bdf336a5f75ed6a5a6a23c9bce344))
* ✨ expand platform support in FAQ and features ([570a768](https://github.com/andrew001s/SandyFront/commit/570a768e4bf2411e8dce9495fa6542cac7a9c1b6))
* ✨ implementar soporte para modelo de IA local y mejorar la gestión de proveedores de IA ([1d42869](https://github.com/andrew001s/SandyFront/commit/1d4286931c41a664bd57162f9d49ba1b95ce48ab))
* ✨ implementar soporte para tokens efímeros en conexiones de stream y WebSocket ([535c69c](https://github.com/andrew001s/SandyFront/commit/535c69c3cf57525205aab7bc51777457e124f850))
* ✨ implementar streaming de respuestas de Gemini y manejar errores de IA ([6b241ac](https://github.com/andrew001s/SandyFront/commit/6b241ac181c23dc3cf72d8536728bad8a533b455))
* ✨ integrar Rollbar para el seguimiento de errores en el cliente y servidor ([2d79011](https://github.com/andrew001s/SandyFront/commit/2d790113043f222cb8ccd59be2f252e45cee92c5))
* ✨ mejorar manejo de búsqueda en FishVoiceDialog y optimizar imágenes en Support y AvatarModelListCard ([04c3d4c](https://github.com/andrew001s/SandyFront/commit/04c3d4c194accdea9e5d8a5b94e3acfb4239aeaa))
* ✨ mejorar manejo de perfil y estado en useKickAuth para manejar respuestas vacías ([4d512f9](https://github.com/andrew001s/SandyFront/commit/4d512f9d56f399661348ea5d4d109feff2eb1e1a))
* add PostHog analytics integration ([f02ea66](https://github.com/andrew001s/SandyFront/commit/f02ea66b0838641d731f2f75fe0d33feb7ef211e))
* **AiStep:** ✨ actualizar enlace para crear API key en OpenRouter ([c76ae7e](https://github.com/andrew001s/SandyFront/commit/c76ae7eec22c0dd18339285fb97ee99da7212cfd))
* **Dictaphone:** ✨ mejorar manejo del estado del micrófono y la intención de escucha ([c6c5a98](https://github.com/andrew001s/SandyFront/commit/c6c5a98c8fa84e854e316539fff9c311890ccce1))
* **onboarding:** ✨ add theme and speech recognition steps, enhance onboarding UI ([a543642](https://github.com/andrew001s/SandyFront/commit/a543642605858cf404636d71657b288498215b3e))
* **onboarding:** ✨ agregar componente SandyCoreStep y soporte para configuración de personalidad VTuber ([46909fc](https://github.com/andrew001s/SandyFront/commit/46909fcbea3a1f4e5a273809b0e4abf5c47f325c))
* **onboarding:** ✨ agregar soporte para configuración de Azure Speech en el flujo de onboarding ([8d2e4dd](https://github.com/andrew001s/SandyFront/commit/8d2e4dd3795437673e1b7e4333225adbf828d0db))
* **onboarding:** ✨ añadir documentación oficial en pasos de onboarding ([28a99a2](https://github.com/andrew001s/SandyFront/commit/28a99a29fef0abbe1a382412a8cb8bd816f06c5d))
* **onboarding:** ✨ implementar mejoras en el flujo de onboarding y gestión de estado ([03ee957](https://github.com/andrew001s/SandyFront/commit/03ee95773bff93f398124c9eb5233a0a8b665032))
* **onboarding:** implement onboarding flow and require onboarding component ([ece91a1](https://github.com/andrew001s/SandyFront/commit/ece91a177cde1ddfb6ef822d6558d380cfa2b909))
* **ServiceStartCard:** ✨ mejorar manejo de estado y autenticación de usuario ([222dc4a](https://github.com/andrew001s/SandyFront/commit/222dc4ad2cab3fbe55c36660bd13ab281c6ad458))
* **settings:** ✨ agregar soporte para tamaño de fragmento en la configuración ([6404930](https://github.com/andrew001s/SandyFront/commit/6404930d1ed1add95925ee7f2ef4c0cb6f191286))
* **settings:** ✨ normalizar proveedor TTS y agregar validaciones de configuración de voz ([9ff4ed3](https://github.com/andrew001s/SandyFront/commit/9ff4ed31838ff585ccb0c6187493ae3b1dd7edf4))
* **tour:** ✨ agregar funcionalidad de tour en el dashboard y componentes relacionados ([e054cb6](https://github.com/andrew001s/SandyFront/commit/e054cb6a97689ce81eaaf8243097849a41c687f9))
* **VTubeStudio:** ✨ implementar conexión compartida y manejo de estado para múltiples instancias ([656e48e](https://github.com/andrew001s/SandyFront/commit/656e48e1a180422fdf30d2b9c35b6ca18f995934))


### Bug Fixes

* **onboarding:** 🐛 eliminar tipo StepProps en CompletedStep ([0208c06](https://github.com/andrew001s/SandyFront/commit/0208c06c0fa688ae0f7a17c754b9164a7e2bad13))

### [0.1.7](https://github.com/andrew001s/SandyFront/compare/v0.1.5...v0.1.7) (2026-08-15)


### Features

* ✨ actualizar metadatos de SEO en las páginas de política de privacidad y términos de servicio ([de6e2e3](https://github.com/andrew001s/SandyFront/commit/de6e2e323025211c7715cfb9a62e0ad60790a30f))
* ✨ agregar carga de variables de entorno y mejorar la gestión de permisos en las acciones del servidor ([b492ddb](https://github.com/andrew001s/SandyFront/commit/b492ddb4709415d19ce83aee6e78c2f7ca58f806))
* ✨ agregar Google Tag Manager para mejorar el seguimiento de eventos ([cc80d81](https://github.com/andrew001s/SandyFront/commit/cc80d815a518a80ddbea31126638a28c8dd7da65))
* ✨ agregar integración de Microsoft Clarity para seguimiento de eventos ([8f6df2e](https://github.com/andrew001s/SandyFront/commit/8f6df2e21cb9bae2463080763db8a57a8452a838))
* ✨ expand platform support in FAQ and features ([570a768](https://github.com/andrew001s/SandyFront/commit/570a768e4bf2411e8dce9495fa6542cac7a9c1b6))
* ✨ implementar soporte para tokens efímeros en conexiones de stream y WebSocket ([535c69c](https://github.com/andrew001s/SandyFront/commit/535c69c3cf57525205aab7bc51777457e124f850))
* ✨ integrar Rollbar para el seguimiento de errores en el cliente y servidor ([2d79011](https://github.com/andrew001s/SandyFront/commit/2d790113043f222cb8ccd59be2f252e45cee92c5))
* ✨ mejorar manejo de búsqueda en FishVoiceDialog y optimizar imágenes en Support y AvatarModelListCard ([04c3d4c](https://github.com/andrew001s/SandyFront/commit/04c3d4c194accdea9e5d8a5b94e3acfb4239aeaa))
* ✨ mejorar manejo de perfil y estado en useKickAuth para manejar respuestas vacías ([4d512f9](https://github.com/andrew001s/SandyFront/commit/4d512f9d56f399661348ea5d4d109feff2eb1e1a))
* add PostHog analytics integration ([f02ea66](https://github.com/andrew001s/SandyFront/commit/f02ea66b0838641d731f2f75fe0d33feb7ef211e))
* **onboarding:** ✨ add theme and speech recognition steps, enhance onboarding UI ([a543642](https://github.com/andrew001s/SandyFront/commit/a543642605858cf404636d71657b288498215b3e))
* **onboarding:** ✨ agregar componente SandyCoreStep y soporte para configuración de personalidad VTuber ([46909fc](https://github.com/andrew001s/SandyFront/commit/46909fcbea3a1f4e5a273809b0e4abf5c47f325c))
* **onboarding:** ✨ añadir documentación oficial en pasos de onboarding ([28a99a2](https://github.com/andrew001s/SandyFront/commit/28a99a29fef0abbe1a382412a8cb8bd816f06c5d))
* **onboarding:** ✨ implementar mejoras en el flujo de onboarding y gestión de estado ([03ee957](https://github.com/andrew001s/SandyFront/commit/03ee95773bff93f398124c9eb5233a0a8b665032))
* **onboarding:** implement onboarding flow and require onboarding component ([ece91a1](https://github.com/andrew001s/SandyFront/commit/ece91a177cde1ddfb6ef822d6558d380cfa2b909))
* **tour:** ✨ agregar funcionalidad de tour en el dashboard y componentes relacionados ([e054cb6](https://github.com/andrew001s/SandyFront/commit/e054cb6a97689ce81eaaf8243097849a41c687f9))


### Bug Fixes

* **onboarding:** 🐛 eliminar tipo StepProps en CompletedStep ([0208c06](https://github.com/andrew001s/SandyFront/commit/0208c06c0fa688ae0f7a17c754b9164a7e2bad13))

### [0.1.6](https://github.com/andrew001s/SandyFront/compare/v0.1.5...v0.1.6) (2026-08-13)


### Features

* ✨ actualizar metadatos de SEO en las páginas de política de privacidad y términos de servicio ([de6e2e3](https://github.com/andrew001s/SandyFront/commit/de6e2e323025211c7715cfb9a62e0ad60790a30f))
* ✨ agregar carga de variables de entorno y mejorar la gestión de permisos en las acciones del servidor ([b492ddb](https://github.com/andrew001s/SandyFront/commit/b492ddb4709415d19ce83aee6e78c2f7ca58f806))
* ✨ agregar Google Tag Manager para mejorar el seguimiento de eventos ([cc80d81](https://github.com/andrew001s/SandyFront/commit/cc80d815a518a80ddbea31126638a28c8dd7da65))
* ✨ agregar integración de Microsoft Clarity para seguimiento de eventos ([8f6df2e](https://github.com/andrew001s/SandyFront/commit/8f6df2e21cb9bae2463080763db8a57a8452a838))
* ✨ expand platform support in FAQ and features ([570a768](https://github.com/andrew001s/SandyFront/commit/570a768e4bf2411e8dce9495fa6542cac7a9c1b6))
* ✨ implementar soporte para tokens efímeros en conexiones de stream y WebSocket ([535c69c](https://github.com/andrew001s/SandyFront/commit/535c69c3cf57525205aab7bc51777457e124f850))
* ✨ integrar Rollbar para el seguimiento de errores en el cliente y servidor ([2d79011](https://github.com/andrew001s/SandyFront/commit/2d790113043f222cb8ccd59be2f252e45cee92c5))
* ✨ mejorar manejo de perfil y estado en useKickAuth para manejar respuestas vacías ([4d512f9](https://github.com/andrew001s/SandyFront/commit/4d512f9d56f399661348ea5d4d109feff2eb1e1a))
* add PostHog analytics integration ([f02ea66](https://github.com/andrew001s/SandyFront/commit/f02ea66b0838641d731f2f75fe0d33feb7ef211e))
* **onboarding:** ✨ add theme and speech recognition steps, enhance onboarding UI ([a543642](https://github.com/andrew001s/SandyFront/commit/a543642605858cf404636d71657b288498215b3e))
* **onboarding:** ✨ añadir documentación oficial en pasos de onboarding ([28a99a2](https://github.com/andrew001s/SandyFront/commit/28a99a29fef0abbe1a382412a8cb8bd816f06c5d))
* **onboarding:** implement onboarding flow and require onboarding component ([ece91a1](https://github.com/andrew001s/SandyFront/commit/ece91a177cde1ddfb6ef822d6558d380cfa2b909))


### Bug Fixes

* **onboarding:** 🐛 eliminar tipo StepProps en CompletedStep ([0208c06](https://github.com/andrew001s/SandyFront/commit/0208c06c0fa688ae0f7a17c754b9164a7e2bad13))

### [0.1.5](https://github.com/andrew001s/SandyFront/compare/v0.1.4...v0.1.5) (2026-08-03)


### Features

* ✨Add Open Graph metadata and icons for improved SEO and social sharing ([e6f8ca9](https://github.com/andrew001s/SandyFront/commit/e6f8ca958d06b90c33314e50e4244a268b30f85e))
* ✨enhance AvatarContainer with new expression and hotkey management features ([32ff611](https://github.com/andrew001s/SandyFront/commit/32ff611b6a86e553df1b0a4d290619c82c493250))
* **conexiones:** 🔗 integra la conexión de YouTube con OAuth de Google ([df229f9](https://github.com/andrew001s/SandyFront/commit/df229f91140bb06f900b7191714fd7f6b0aa9c79))
* **icons:** ✨ agregar icono de Apple Touch y favicon en formato PNG ([ca46bac](https://github.com/andrew001s/SandyFront/commit/ca46bacff30fc79e2523d9adea8dfe1d01998d9f))
* **landing:** ✨ agregar nuevos íconos de navegación y optimizar la carga de componentes dinámicos ([e6503a7](https://github.com/andrew001s/SandyFront/commit/e6503a75c7f1fcc22d78edb53ab989b01322f4f6))
* **legal:** ✨ agregar páginas de Política de Privacidad y Términos del Servicio ([f270ad0](https://github.com/andrew001s/SandyFront/commit/f270ad0b092db5c30ae72b65ff791e23cc9daa88))
* **metadata:** ✨ actualizar el título en los metadatos para reflejar la funcionalidad de conversación con el chat ([56b1074](https://github.com/andrew001s/SandyFront/commit/56b1074cb90710a66036dfcf45a1735364bb1fcd))
* **metadata:** ✨ actualizar el título y el texto en el componente Hero para reflejar la marca Sandy Studio ([d66dc85](https://github.com/andrew001s/SandyFront/commit/d66dc85b1fc2d2946fcc622f9982a94f000b6e49))
* **páginas:** ✨ agregar nuevas páginas para VTuber con IA y Bot de chat para Twitch y Kick, incluyendo SEO y contenido relevante ([f19dc42](https://github.com/andrew001s/SandyFront/commit/f19dc427938280a0a2e46c07cb6f29428f6f1dcb))
* **support:** ✨ agregar botón de Ko-Fi y badge de Product Hunt para apoyo al proyecto ([970fa15](https://github.com/andrew001s/SandyFront/commit/970fa1599e040393091caa9fafbc580e519ff7cf))


### Bug Fixes

* **conexiones:** 🐛 muestra el avatar del canal de YouTube ([76ba819](https://github.com/andrew001s/SandyFront/commit/76ba819fb4f5720b0f91a89d4c1cc6f0a4ca29ef))
* **favicon:** 🐛 actualizar el archivo favicon.ico ([db06cf4](https://github.com/andrew001s/SandyFront/commit/db06cf4ec8457d6583359ecbb6720c086f2d51ed))
* **metadata:** 🐛 actualizar la ruta del ícono a favicon.ico ([b400fa3](https://github.com/andrew001s/SandyFront/commit/b400fa3bda49a362912c5314f4b13351e62065b1))
* **metadata:** 🐛 actualizar la verificación de Google en los metadatos ([72ff57b](https://github.com/andrew001s/SandyFront/commit/72ff57b257bddaa331bea4b7b4b94551c3b6d4d2))

### [0.1.4](https://github.com/andrew001s/SandyFront/compare/v0.1.2...v0.1.4) (2026-08-03)


### Features

* add kick integration ([15e551a](https://github.com/andrew001s/SandyFront/commit/15e551a4207b5087e421241ae58beb08e81bf07c))
* refine twitch service controls ([f6c6492](https://github.com/andrew001s/SandyFront/commit/f6c6492f5600d5e54355035c2efae6c9e6bf6385))
* **settings:** ✨ mejora la preview clicable de la voz ([fc2c4d0](https://github.com/andrew001s/SandyFront/commit/fc2c4d0e6545cc85f4b16ef1970dbe7a3dd03f32))

### [0.1.3](https://github.com/andrew001s/SandyFront/compare/v0.1.2...v0.1.3) (2026-08-02)


### Features

* add kick integration ([15e551a](https://github.com/andrew001s/SandyFront/commit/15e551a4207b5087e421241ae58beb08e81bf07c))
* refine twitch service controls ([f6c6492](https://github.com/andrew001s/SandyFront/commit/f6c6492f5600d5e54355035c2efae6c9e6bf6385))

### [0.1.2](https://github.com/andrew001s/SandyFront/compare/v0.1.1...v0.1.2) (2026-08-01)

### 0.1.1 (2026-08-01)


### Features

* :boom: Migration NextJS ([6e43f8c](https://github.com/andrew001s/SandyFront/commit/6e43f8caa99954dce5defb2d214cb7c3cdeaf7cd))
* :sparkles: Agregar configuración de Biome y actualizar scripts de lint y format en package.json ([a199f09](https://github.com/andrew001s/SandyFront/commit/a199f099646f8a75933864e09381272c14c9aeca))
* :sparkles: Agregar configuración de Lefthook, commitlint y actualizar .npmrc ([1a18e1f](https://github.com/andrew001s/SandyFront/commit/1a18e1fdd8b5db8071bec8e46139dcb138d0554f))
* :sparkles: Implement microphone control functions ([a76731a](https://github.com/andrew001s/SandyFront/commit/a76731a19b58a55d07032341974944c38b9bdc7f))
* :sparkles: Init Vite React ([7eaadb4](https://github.com/andrew001s/SandyFront/commit/7eaadb4281afae64a74a63771bd772fdb8eb4a4f))
* ✨ Actualizar plantilla .env para incluir configuraciones predeterminadas de API, Azure Speech y WebSocket ([92425e6](https://github.com/andrew001s/SandyFront/commit/92425e686d312d8851d386da77ac99f807d65a11))
* ✨ Actualizar plantilla .env y README para incluir configuración de WebSocket y Azure Speech Services ([eb110ea](https://github.com/andrew001s/SandyFront/commit/eb110ea62035d737b5d8363e431867e6966436ea))
* ✨ actualizar README.md con instrucciones de instalación y uso ([7b65f6c](https://github.com/andrew001s/SandyFront/commit/7b65f6cfb20ceb5894956ea42dc0983f1094bcbe))
* ✨ Actualizar variables de entorno en .env.template y README.md ([2b47e2e](https://github.com/andrew001s/SandyFront/commit/2b47e2e93c23b0d2037e316fa5c64314bbcb04ac))
* ✨ add shadcn UI components ([c6d64cb](https://github.com/andrew001s/SandyFront/commit/c6d64cb77efab28c033e30de6051aaf1d2977cef))
* ✨ agregar componentes de interfaz y lógica de conexión, incluyendo el manejo de estado y temas ([2ea7eec](https://github.com/andrew001s/SandyFront/commit/2ea7eecbd6a6fa186a2187a9d096461e28dcb109))
* ✨ Agregar configuración de Biome para mejorar el formateo y la linting del código ([418a294](https://github.com/andrew001s/SandyFront/commit/418a294a768fd71a5c1889c7fcadb70118d034f4))
* ✨ Agregar configuración de commitlint y lefthook para mejorar el flujo de trabajo ([ba56ed6](https://github.com/andrew001s/SandyFront/commit/ba56ed624d3fcf878a6822ff9f4d492358136b33))
* ✨ Agregar manejo de conexión y autenticación de Twitch en ConnectionCardBot ([c51547e](https://github.com/andrew001s/SandyFront/commit/c51547ed5e693c00f9e617525daf060add697ba3))
* ✨ Agregar manejo de tokens de autenticación y optimizar el contexto de autenticación de Twitch ([d36f42d](https://github.com/andrew001s/SandyFront/commit/d36f42d6b14488869bbdb5cb266122b84ed1bec3))
* ✨ agregar plantilla .env con variable VITE_API_URL para configuración de la API ([242580f](https://github.com/andrew001s/SandyFront/commit/242580f6270afdb82d38d9fa0f2358a51363e64e))
* ✨ Añadir funcionalidad de bot y contexto para el manejo de estado del bot ([fa8eeb0](https://github.com/andrew001s/SandyFront/commit/fa8eeb0e753d8cd1d5abee8b941905cad4f596fd))
* ✨ Añadir gestión de audio y chat en tiempo real mediante WebSocket ([94212b3](https://github.com/andrew001s/SandyFront/commit/94212b3df2d99f0672840bc073e794d705d65b8c))
* ✨ Añadir integración de reconocimiento de voz y funcionalidades de audio ([532d4ef](https://github.com/andrew001s/SandyFront/commit/532d4efcf5dd0d763a591eea52e8f27c61795ec9))
* ✨ Change UI components and styles for improved design and functionality ([9853e80](https://github.com/andrew001s/SandyFront/commit/9853e80c4c22c9ca6c4975518e5b7a2ac6543384))
* ✨ Integrar autenticación de Twitch y agregar rutas para el manejo de callbacks ([a21dd84](https://github.com/andrew001s/SandyFront/commit/a21dd84928b7dae56a942581d5ba619b7f398217))
* ✨ integrate Tailwind CSS and improve microphone controls ([2cba077](https://github.com/andrew001s/SandyFront/commit/2cba0775b5a1f0f143fbb35a00a3ef25feaf217c))
* ✨ Mejorar el manejo de autenticación de Twitch y agregar almacenamiento del código de autorización ([0ebd1f0](https://github.com/andrew001s/SandyFront/commit/0ebd1f0931d8d85fdd5feb66f6fc0cd175a2deee))
* ✨ Mejorar la autenticación de Twitch y optimizar el manejo de estado en los componentes ([e5731c9](https://github.com/andrew001s/SandyFront/commit/e5731c925e3cb2980169f39fa0a6129a24445b15))
* ✨ Mejorar la gestión de audio en la transcripción, añadiendo cola de reproducción ([cfdecdd](https://github.com/andrew001s/SandyFront/commit/cfdecddd494f76e8e0895930e34a11920fbaf64e))
* ✨ Refactor autenticación de Twitch y agregar contextos para manejo de estado ([bf2cdfc](https://github.com/andrew001s/SandyFront/commit/bf2cdfc8b47c8437f89e9c56731856450f63f2d7))
* ✨ Se añadió la funcionalidad de obtención de perfiles y la interfaz de perfiles. ([9c42b14](https://github.com/andrew001s/SandyFront/commit/9c42b146719ac6993f401b8a379ed9a6eb131e4a))
* add Claude skills for frontend design and react best practices ([d701d0f](https://github.com/andrew001s/SandyFront/commit/d701d0f5e4bb4be8e21843ba53185e0f624b1f8f))
* add Claude skills for frontend design and react best practices ([4d28fc6](https://github.com/andrew001s/SandyFront/commit/4d28fc6627a0689c49b2682ac93020ddcaca8d9e))
* **Dictaphone:** ✨ Añadir animación de escritura ([bb3b3db](https://github.com/andrew001s/SandyFront/commit/bb3b3dbf8781c6426055705e1eaa7e329279e9b1))
* **Dictaphone:** ✨ Formatear el contenido de la transcripción con un prefijo ([7e5580d](https://github.com/andrew001s/SandyFront/commit/7e5580dd0ef2a969d48deff3478022e7478579c8))
* **Footer:** ✨ Añadir componente Footer con enlaces a redes sociales y animaciones ([14a76f1](https://github.com/andrew001s/SandyFront/commit/14a76f19d3df51463307c4dc97233ccaeeeac2a9))
* **layout:** ✨ Actualizar título y descripción de la aplicación SandyIA ([50cce15](https://github.com/andrew001s/SandyFront/commit/50cce15ef67bd724c38c3cacb8a95f39b8fe26b9))
* **template:** ✨ Añadir plantilla para solicitudes de mejora y nuevas funcionalidades ([aec9887](https://github.com/andrew001s/SandyFront/commit/aec98878c35cfec21a8980f559ef5b99d112312b))
* **Terminal:** ✨ Añadir componente de terminal con funcionalidad de mosrtar mensajes ([c738778](https://github.com/andrew001s/SandyFront/commit/c7387785dfcb03488ffdc032152cf4eeeaaf2249))
* **Terminal:** ✨ Integrar framer-motion para animaciones en el componente de terminal ([85080d3](https://github.com/andrew001s/SandyFront/commit/85080d35f122de0c5216412717522e11e4d9985c))
* **TerminalSandy:** ✨ Añadir componente TerminalSandy para mostrar mensajes en tiempo real ([1355e10](https://github.com/andrew001s/SandyFront/commit/1355e10655ac05fcf4e7feefa632bdfa67cc15af))
* **TwitchCallback:** ✨ Añadir animaciones y mejorar la interfaz de usuario con framer-motion ([2512cc9](https://github.com/andrew001s/SandyFront/commit/2512cc92ac32a1cafff64252dc5e0138faa33570))


### Bug Fixes

* :bug: Cambiar importaciones de ProfileModel a tipo para mejorar la claridad ([afc9773](https://github.com/andrew001s/SandyFront/commit/afc977340b2666f81c5e048cae70b99fd2658ab9))
* 🐛 actualizar script de desarrollo para permitir acceso desde cualquier host ([efd303a](https://github.com/andrew001s/SandyFront/commit/efd303a2f16dd0fff2b0876696b983bbcf05354e))
* 🐛 corregir formato de bloques de código y mejorar instrucciones en README.md ([fee11dc](https://github.com/andrew001s/SandyFront/commit/fee11dcde8a2e815833a97351c7dd891eba5d0ca))
* 🐛 corregir instrucciones para iniciar el servidor de desarrollo en README.md ([731af15](https://github.com/andrew001s/SandyFront/commit/731af15dc0b23bec136e892b8b31422b5ece8669))
* 🐛 corregir la URL base del API a localhost:8000 ([07e618c](https://github.com/andrew001s/SandyFront/commit/07e618cd1e22fd65740fb28cce4b3d623bec82e6))
* ajusta paleta clara y botones morados en tarjetas de conexión ([8c9ace7](https://github.com/andrew001s/SandyFront/commit/8c9ace7e9172b5f7301f859dd63b2c21d7df10ac))
* **Chat:** 🐛 Cambiar la URL de WebSocket a la variable de entorno para mayor flexibilidad ([853a5da](https://github.com/andrew001s/SandyFront/commit/853a5dae19fba6a9421f2e1e44616779cf0a4a75))
* **layout:** 🐛 Ajustar el formato de la descripción en los metadatos ([5798cdf](https://github.com/andrew001s/SandyFront/commit/5798cdf4ac6f96df3c26c914a75d9de691bf7aa0))
* **Terminal:** 🐛 Corregir el texto de cierre del componente Terminal ([68a307a](https://github.com/andrew001s/SandyFront/commit/68a307a098be4747c45def739e8c7c83528c001f))
* **TwitchAuth:** 🐛 Corregir URI de redirección en twitchAuth.ts ([9492b08](https://github.com/andrew001s/SandyFront/commit/9492b0878af481390ea6f0e8c634a9bdd4b1c7f8))
* **TwitchAuth:** 🐛 Normalizar comillas en el archivo ([6002e84](https://github.com/andrew001s/SandyFront/commit/6002e848596e2420b3d2c9758d847303d867a877))
