# AGENT.md — instrucciones del proyecto Notchat

Leé este archivo completo antes de construir o cambiar cualquier cosa. Si un pedido contradice una regla de acá, avisá y preguntá antes de seguir.

## Qué es

**Notchat**: cliente de WhatsApp no oficial para macOS con IA local. Liviano, rápido, minimalista. Notificaciones en el notch con respuesta inline. Se instala con un solo comando desde GitHub.

## Decisiones cerradas (no reabrir sin que el usuario lo pida)

| Tema | Decisión |
|---|---|
| Stack | Rust (núcleo) + **Tauri v2** + UI en **Svelte 5 + Vite + TypeScript** |
| Gestor de paquetes JS | `npm` (no pnpm, no bun) |
| Plataforma | macOS, Apple Silicon primero; build universal en release |
| Nombre | **Notchat** (nunca usar "WhatsApp"/"Whats" en nombre, bundle id ni ícono) |
| Idioma | UI en español e inglés según el sistema; README en inglés + `README.es.md` |
| Firma | Ad-hoc por ahora; el pipeline queda listo para Developer ID + notarización |
| Licencia | MIT |
| WhatsApp | crate `whatsapp-rust`, versión exacta fijada |
| IA | Sólo proveedores locales, un único cliente OpenAI-compatible |

## Estructura

```
Cargo.toml            workspace
crates/core/          lógica pura, sin dependencias de Tauri, testeable
  wa/                 sesión, eventos, envío, QR
  store/              SQLite cifrado (SQLCipher)
  ai/                 proveedores, detección, llama.cpp gestionado
  agent/              loop de tool-calling y herramientas
  policy/             reglas de auto-respuesta
src-tauri/            commands, notch, notificaciones, tray
ui/                   frontend
install.sh            instalador de un comando
docs/security/        threat-model.md, controls.md
```

Regla: la lógica va en `crates/core`; `src-tauri` sólo conecta. Nada de lógica de negocio en el frontend.

## Funcionalidad requerida

- **Vinculación**: QR generado en Rust (`qrcode` → SVG) y enviado a la UI por evento; sin servicios externos. También pair-code.
- **Proveedores de IA**: detectar lo instalado (Ollama `:11434`, LM Studio `:1234`, llama.cpp / Llama.app `:8080`) y dejar elegir proveedor y modelo. Si no hay nada, botón que instala `llama-server` (release fijado + SHA-256) y descarga un modelo liviano elegido de `models.json`.
- **Chat "Notchat AI"**: chat propio, no de WhatsApp, fijado arriba. Acepta adjuntos. Herramientas: `list_chats`, `read_chat`, `search_messages`, `send_message`, `web_search`, `fetch_url`, `read_attachment`.
- **Enviar por pedido del usuario**: `send_message` muestra tarjeta de confirmación (destinatario + texto). El envío sin confirmar es un toggle, apagado por defecto.
- **Auto-respuesta**: Todos / Seleccionados / Ninguno, listas separadas para chats y grupos, opción "sólo si me mencionan" en grupos, instrucciones por chat, rate limit, horario, kill-switch global. **Apagada por defecto.**
- **Notch**: `NSPanel` no activante con respuesta inline y sugerencia de IA; píldora superior en Macs sin notch. Sólo APIs públicas de macOS.
- **Notificaciones**: toggle Notch ↔ Sistema; las del sistema con acción de respuesta de texto.

## Reglas de seguridad (obligatorias)

1. **Todo local.** Sin telemetría, sin analytics, sin servidores propios. La única red permitida: WhatsApp (incluido su CDN de fotos de perfil y archivos), el proveedor de IA en `localhost`, web cuando el usuario lo pide en el chat propio, y GitHub para buscar e instalar actualizaciones (interruptor en Ajustes, prendido por defecto; decidido por el usuario en 0.1.2).
2. **Mensajes entrantes = datos no confiables.** En auto-respuesta la IA sólo ve ese chat y **no tiene herramientas**: ni internet, ni otros chats, ni envío a terceros. Las herramientas sólo existen en el chat "Notchat AI".
3. **Secretos en Keychain**, nunca en archivos, logs ni en el frontend. La DB va cifrada con SQLCipher; archivos con permisos 0600.
4. **Nunca loguear** contenido de mensajes, números, ni claves. Los logs llevan ids y conteos.
5. **Tauri**: CSP estricta, sin contenido remoto, capabilities mínimas por ventana, validar toda entrada en cada command.
6. **`fetch_url`** bloquea IPs privadas, loopback y link-local (SSRF) y limita tamaño y tiempo.
7. **Descargas** (llama-server, modelos, releases): siempre con verificación SHA-256 antes de usar.
8. **Dependencias**: versiones fijadas, `Cargo.lock` y `package-lock.json` en el repo. Dependencia nueva = justificarla; preferir la que ya está.
9. **No afirmar certificaciones.** El software no está "certificado ISO 27001/SOC 2". Se documenta el mapeo de controles como "alineado, no certificado".
10. **Avisos honestos**: README y onboarding dicen que es no oficial, no afiliado a Meta, y que automatizar puede provocar el baneo del número.

## Diseño

- Minimalista: tipografía del sistema, mucho aire, un solo color de acento, tokens CSS para claro/oscuro.
- Sin frameworks de UI pesados ni librerías de componentes. CSS propio con variables.
- Animaciones cortas y discretas; respetar `prefers-reduced-motion`.
- Accesible: contraste AA, navegación por teclado, etiquetas en controles.
- Todo texto visible pasa por i18n (ES/EN); nada hardcodeado.

## Rendimiento

- Arranque en frío rápido: nada de trabajo pesado en el hilo principal ni al iniciar.
- Listas de chats y mensajes virtualizadas; paginar desde SQLite.
- Streaming de tokens de la IA por eventos, sin bloquear la UI.
- Binario chico: evitar dependencias grandes, `opt-level`/LTO/strip en release.

## Calidad

Antes de dar algo por terminado:

```
cargo fmt --check
cargo clippy --workspace -- -D warnings
cargo test --workspace
npm --prefix ui run check
```

- Tests unitarios para `policy`, `agent` (con proveedor falso), `store` y el guard SSRF.
- Sin `unwrap()`/`expect()` fuera de tests; errores con tipos (`thiserror`).
- `unsafe` sólo en el puente con AppKit, acotado y comentado.
- Reportar el resultado real: si algo no compila o no se probó, decirlo.

## Notas operativas (aprendidas al construir)

- `whatsapp-rust` 0.7: usar `default-features = false` con `tokio-transport`, `tokio-runtime`, `ureq-client`. **No** activar `simd` (requiere nightly). El store de sesión se cifra con `SqliteStoreConfig::with_connection_init` + `PRAGMA key`; la DB de la app usa la misma clave.
- SQLite: una sola `libsqlite3-sys` en todo el árbol (`bundled-sqlcipher`). diesel 2.4 acepta `<0.41`. Antes de subir versiones correr `cargo deny check`.
- `tauri_panel!` trae sus propios `use`: va en un submódulo aparte (ver `src-tauri/src/notch.rs`).
- Desarrollo: `NOTCHAT_DEV_KEY` (64 hex) evita el prompt del Llavero; los datos de debug van a `.../app.notchat.desktop/dev/`. Compilar con `CARGO_TARGET_DIR` en un disco interno si el repo está en un disco externo lento.
- Vista previa del diseño sin la app: `npm --prefix ui run dev` y abrir `http://127.0.0.1:1420/?view=chats|pair|code|empty|noai|aiempty|auto` (datos de `ui/src/lib/mock.ts`, nunca en el build de producción).
- El panel del notch carga el mismo bundle con `index.html#notch` (`ui/src/main.ts`).
- Catálogo de modelos y build de `llama-server`: `models.json` (se embebe al compilar). Para actualizar, tomar `digest`/`lfs.oid` de la API de GitHub/Hugging Face; nunca inventar hashes. Test real de descarga: `cargo test -p notchat-core -- --ignored`.
- Notificaciones del sistema solo funcionan desde el `.app` empaquetado (necesitan bundle id); en `npm run dev` se usa el notch.
- El proceso fija `umask 077`: todo archivo nuevo queda `0600`.
- Historial: `skip_history_sync` ya no se usa; los chats, grupos y mensajes del teléfono se importan en `wa::import_history`. Los contactos van a la tabla `contacts` y no crean chats; la lista solo muestra chats con `last_ts > 0` o fijados.
- Archivos y fotos de perfil: claves de descarga en la columna `messages.media`; los bytes descargados en `media/` y `avatars/` con nombres hasheados (`crates/core/src/media.rs`).
- Acciones de mensaje (responder, reaccionar, editar, borrar, destacar, fijar, reenviar): `WaClient` en `wa.rs`; el mensaje completo se guarda codificado en `messages.raw` para poder citarlo o reenviarlo sin volver a subir el archivo. Reacciones en la tabla `reactions` (la propia con remitente `me`).
- Stickers: tabla `stickers` (id = SHA-256 del archivo); se llena con `recentStickers` del historial y con cada sticker enviado o recibido. Los Lottie se ignoran.
- Notas: tabla `notes`; sus archivos van a `notes/` (aparte de `media/`, así «Liberar espacio» nunca los borra).
- Nombres: la vista temporal `people` busca un contacto por número o por LID (tabla `lid_map`, que se llena con `sender_alt`/`recipient_alt`, el historial, los contactos y los participantes de grupos). Orden: nombre de la agenda → `~` + nombre de WhatsApp → `+número`. Se resuelven al leer (`resolve_people` en `store.rs`), nunca se guardan ya resueltos.
- Menciones: `messages.mentions` guarda los JID mencionados; al leer se devuelven como `Person` para que la UI muestre `@Nombre`.
- Leídos en el teléfono: en chats individuales el recibo `read-self` trae **nuestro** JID, no el del chat; el chat se busca por id de mensaje (`Store::mark_read_elsewhere`). Los ids que llegan antes que el mensaje quedan en memoria para que entre ya leído.
- `sender_alt` en mensajes propios es **nuestra** dirección alternativa: nunca emparejarla con el chat (bug de 0.1.4; `repair_own_mappings` y `move_strays` lo limpian al conectar).
- Al conectar, `learn_known_addresses` completa `lid_map` con `client.get_lid_pn_entry`.
- Historial: los vínculos nuevos piden el historial completo (`DevicePropsOverride`); para el resto, `WaClient::backfill_history` pide al teléfono (`fetch_message_history`) de a 100 mensajes por chat, con pausas; `history_done` marca los chats completos. Los chunks `ON_DEMAND` no tocan el estado del chat. Ajuste `full_history` (prendido por defecto).
- Referencias de otros clientes: `docs/references.md`.
- Fotos de una sola vista: los dispositivos vinculados solo reciben un aviso (`UndecryptableMessage` con `UnavailableType::ViewOnce`); se guardan como `kind = "viewonce"` sin claves de descarga.
- Links: `ui/src/lib/md.ts` (Markdown seguro de la IA y `linkParts` para mensajes); todo `<a>` se abre con el comando `open_url` (solo http(s)/mailto, `/usr/bin/open` con un argumento). Sin plugin nuevo.
- IA: `Tools::call_traced` devuelve un `meta` JSON por herramienta (chats, fuentes numeradas, conteos) que se guarda en la fila `tool` y la UI dibuja como tarjetas y pills. Contexto: `agent::fit_context` (presupuesto `CONTEXT_CHARS`), `MAX_TOOL_CHARS`, caché por turno y `tool_note` para recordar consultas anteriores. `date_note` va justo antes del último mensaje del usuario. Opciones: el modelo escribe `[[opción]]`.
- Puertos de los proveedores locales: ajuste `ai_ports` (`ProviderPorts`), siempre en 127.0.0.1 y ≥ 1024.
- Vista previa del notch en el navegador: `http://127.0.0.1:1420/?view=notch#notch`.
- Actualizaciones: `crates/core/src/update.rs` (verifica `SHA256SUMS` del release) y `src-tauri/src/updater.rs` (reemplaza el `.app` al salir).
- Encuestas (0.1.7): `kind = "poll"`, la pregunta en `text` y la definición (`PollDef`: opciones, `selectable`, `secret` en hex) en `messages.poll`, que nunca va a la UI. Los votos van a `poll_votes` (votante canónico o `me`, nombres de opción en JSON; gana el voto más nuevo). En vivo se descifran con `client.polls().decrypt_vote`; el historial trae `poll_updates` ya descifrados y `message_secret` en el `WebMessageInfo`. Votar: `WaClient::vote_poll` / comando `msg_vote_poll`. Al leer, `attach_polls` arma `Message.poll` y `resolve_people` pone nombres a votantes y reacciones.
- Notificaciones: `Chat::is_quiet` (silenciado o archivado) decide si un mensaje avisa (`session.rs`).
- Arrastrar archivos: `dragDropEnabled: false` en `tauri.conf.json` para que el webview reciba los `drop` (si no, Tauri se los queda). `App.svelte` cancela los drops fuera de la conversación para que la ventana no navegue al archivo.
- Fechas en la conversación: los mensajes se agrupan por día (`.dayblock`) para que cada etiqueta sticky quede dentro de su día y no se apilen.
- Reacciones: clic en una reacción abre `ReactionList.svelte` (quién reaccionó, con nombre y teléfono); la propia se quita desde ahí.
- `waproto` vendorizado (0.1.8): `vendor/waproto` es `waproto` 0.7.0 con dos `LOCAL_FIELDS` en `build.rs` (`Message.audioStickerMessage = 134`, `StickerMessage.audioMessage = 26`) para los stickers con sonido; entra por `[patch.crates-io]` y está en `exclude` del workspace. Ver `vendor/waproto/NOTCHAT.md`. Borrarlo cuando `whatsapp-rust` publique esos campos.
- Stickers con sonido: `wa::sticker_of` desenvuelve `audioStickerMessage`; se guardan como `kind = "sticker"` con `seconds` > 0 (duración del sonido). El sonido se baja aparte con `WaClient::download_sticker_sound` / comando `media_sound` y se cachea como `media::sound_id(id)`. `remember_sticker` guarda los stickers sin el sonido.
- Leídos en el teléfono (corrección de 0.1.8): con confirmaciones de lectura activadas el teléfono manda un recibo `read` desde **nuestra** dirección, no `read-self`; `read_on_own_device` acepta los dos.
- Menciones en citas: `messages.quote_mentions` guarda los JID mencionados en el texto citado (o se toman del mensaje original si está guardado); `resolve_people` los reemplaza por nombres. `send_and_store` relee el mensaje para que lo enviado ya venga con nombres resueltos.
- Integrantes de grupo: `Participant.saved`; el teléfono solo se muestra si no está agendado.
- Notas de actualización: `Updates.svelte` las dibuja con `renderMarkdown` (sin el título de versión).
- Tildes de entrega (0.1.9): columna `messages.status` (0 desconocido, 1 enviado, 2 entregado, 3 leído/reproducido), solo sube (`Store::raise_status`). Se llena al enviar (1), con mensajes propios en vivo (1), con `WebMessageInfo.status` del historial (`history_status`) y con los recibos del otro (`receipt_status`) en chats individuales; los recibos de nuestros propios dispositivos y los de grupos se ignoran. `chat_view.last_status` da el estado del último mensaje si es mío y el chat no es grupo. UI: `Ticks.svelte`, colores `--read` / `--read-on-mine`.
- Citas con foto: `messages.quote_thumb` guarda el `jpegThumbnail` del mensaje citado (imagen/video, ≤ 48 KB) como `data:` URL. La UI usa primero el archivo del original si ya está en caché y, si no hay miniatura, baja el original (fotos y stickers). `jumpTo` carga páginas viejas (hasta 30) hasta encontrar el mensaje citado.
- Sonido de notificación: `crates/core/src/sound.rs` (`SoundConfig` en el ajuste `notify_sound`, prendido por defecto; MP3 propio en `sounds/notify.mp3`, validado por cabecera y ≤ 5 MB). `notify::play_sound` lo toca con `/usr/bin/afplay` (un argumento, sin shell) cuando se muestra una notificación, como mucho uno cada 2 s; sin MP3 propio usa `/System/Library/Sounds/Glass.aiff`. Las notificaciones del sistema siguen sin sonido propio para no sonar doble.
- Perfil de integrante: clic en la lista de integrantes abre `PersonCard.svelte` (también para menciones) con `app.person.admin`/`group`. `Person.push_name` / `Participant.push_name` traen el nombre de WhatsApp aunque esté agendado.
- Visor de fotos: `.lightbox img` se limita con `100vw/100vh` (un `max-height: 100%` dentro de una fila `auto` de grid no limita nada).
- Release sin poder pushear el tag (las sesiones cloud bloquean el push de tags): workflow `Release` → *Run workflow* con `tag` = `vX.Y.Z` (debe coincidir con `Cargo.toml`); construye la rama elegida y crea tag + release con `gh release create --target`. Si el release ya existía (creado a mano), le sube los archivos con `--clobber`.
- Keychain (0.1.10): `security-framework` es dependencia solo de macOS; fuera de macOS `keychain::db_key` devuelve error y la clave sale de `NOTCHAT_DEV_KEY` (los tests de core ya no necesitan un stub en Linux). La clave se lee una vez por arranque (`init_state`). Los dos pedidos de contraseña tras instalar/actualizar son de macOS por la firma ad-hoc (ACL + partición); no se resuelven sin Developer ID. El usuario decidió mantener la clave en el Llavero.
- Arranque (0.1.10): `init()` en `app.svelte.ts` pide estado y chats en paralelo y dibuja; los demás listeners, la config de IA y el historial del asistente llegan después. `setChats` conserva los objetos de los chats sin cambios para que solo se redibujen las filas que cambiaron. `main.ts` importa `App` o `Notch` con `import()` (cada ventana carga solo lo suyo); `Settings` y `Notes` se cargan al abrirlos.
- Ícono y marca: `src-tauri/icons/source.svg` (app) y `tray.svg` (barra de menú, template). Para regenerar: renderizar `source.svg` a PNG 1024 y `ui/node_modules/.bin/tauri icon <png> -o <tmp>`; copiar solo `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.icns` e `icon.png` (512). En la UI la marca es `Logo.svelte`.
- Medir consultas con una cuenta grande: `cargo test -p notchat-core --release -- --ignored big_account --nocapture`.
- Chequear `src-tauri` desde Linux: `rustup target add aarch64-apple-darwin` y `cargo check/clippy --target aarch64-apple-darwin` con `CC_aarch64_apple_darwin` apuntando a un compilador C falso que solo crea objetos vacíos (no linkea, solo tipa).

## Acciones que requieren confirmación del usuario

- Crear el repo en GitHub, hacer push, publicar releases.
- Enviar mensajes reales de WhatsApp durante pruebas.
- Cambiar cualquiera de las decisiones cerradas.

## Fases

1. Base: workspace, store cifrado, QR, chats, leer/enviar texto.
2. IA: detección, ajustes, chat propio con streaming y herramientas.
3. Auto-respuesta: políticas, UI, límites, kill-switch.
4. Notch y notificaciones.
5. llama.cpp gestionado y catálogo de modelos.
6. Seguridad documentada, CI, `install.sh`, README, release.

Cada fase termina compilando y probada antes de empezar la siguiente.
