# frontend — Salón de Estudio Colaborativo

Aplicación web del Mini-proyecto 2 (750018C Proyecto Integrador I, Univalle).
React + TypeScript + Vite + Tailwind CSS, pensada para cumplir WCAG 2.2 AA.

El frontend **nunca** consulta Firestore: todo dato pasa por la API
([backend-api](https://github.com/miniproyecto-2-pi-1/backend-api)).

## Pantallas (Sprint 0)

La aplicación se recorre como la real: primero las pantallas **públicas**, y al ingresar pasa a las **privadas**.
El ingreso y el registro son de **demostración** (la sesión se guarda en el navegador): la autenticación verdadera
llega en el Sprint 1. Las pantallas que todavía no corresponden muestran solo su título y en qué sprint se harán.

| Ruta | Pantalla | Acceso | Qué hace hoy |
| --- | --- | --- | --- |
| `/` | Inicio | Pública | Bienvenida con "Crear cuenta" e "Ingresar" |
| `/ingreso` | Ingreso | Pública | Validaciones y errores; sirve cualquier correo y contraseña (la contraseña «error» muestra el mensaje de credenciales incorrectas) |
| `/registro` | Registro | Pública | Nombres, apellidos, usuario, correo, contraseña y avatar, con validaciones (el usuario «admin» muestra el error de usuario ocupado) |
| `/ayuda` | Ayuda | Pública | Preguntas frecuentes |
| `/base-tecnica` | **Base técnica (TS-00)** | Pública | Pide el dato a la API (se llega desde el enlace «Base técnica» del pie de página). Botones para ver los tres casos: cargando, error con "Reintentar" y éxito (dato real) |
| `*` | Página no encontrada (404) | Pública | Mensaje claro y enlace a Mis salas. Se ve desde el enlace «Página 404» del pie de página |
| `/salas` | Mis salas | Privada | Título y mensaje: se hará en los sprints 2 y 3 (US-06, US-07, US-08) |
| `/salas/:id` | Sala | Privada | Título y mensaje: se hará en los sprints 3, 4 y 5 (US-09 a US-14) |
| `/perfil` | Perfil | Privada | Título y mensaje: se hará en el Sprint 2 (US-04, US-05) |

Una ruta privada sin sesión lleva al ingreso y, al ingresar, vuelve a la ruta pedida. "Cerrar sesión" vuelve al inicio.

## Estructura

```
src/
├── main.tsx            # Arranque, fuentes y estilos
├── App.tsx             # Rutas
├── config.ts           # URL de la API (VITE_API_URL)
├── index.css           # Guía visual: colores claro y oscuro, foco y componentes
├── components/         # LayoutPublico y LayoutApp (encabezado, navegación, pie), campos, avatar, pantalla pendiente
├── sesion/             # Sesión de demostración y ruta privada
├── hooks/              # useTitulo: título distinto en cada página
└── pages/              # Una página por pantalla
```

## Guía visual aplicada

- Una sola tipografía: **Noto Sans** (instalada con `@fontsource`, sin pedirla a Google).
- Colores como variables en `src/index.css`, en modo claro y oscuro; botón "Modo oscuro" con `aria-pressed`.
- Esquinas de 8 px en botones y campos, 10 px en tarjetas; bordes sólidos de 1,5 px.
- Foco visible de 2 px en todo elemento interactivo.

## Accesibilidad (TS-04)

`<html lang="es">`, título distinto en cada página, enlace «Saltar al contenido», regiones marcadas
(encabezado, navegación, contenido y pie), foco que pasa al contenido al cambiar de pantalla,
estados anunciados con `role="status"` y `role="alert"`, y navegación completa con teclado.

## Variables de entorno

Ver `.env.example`. No hay ninguna clave secreta: solo direcciones y la configuración pública de Firebase Authentication.
Vite las incrusta al compilar, así que en Vercel se definen en *Settings → Environment Variables* y en Docker se pasan
como `--build-arg`.

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `VITE_API_URL` | No (local) / Sí (producción) | URL de la API, sin barra al final. Por defecto `http://localhost:3000` |
| `VITE_REALTIME_URL` | No (local) / Sí (producción) | URL de `backend-realtime` (chat y videollamada), sin barra al final. Local: `http://localhost:3001` |
| `VITE_FIREBASE_API_KEY` | Sí | `apiKey` de la app web, en la consola de Firebase |
| `VITE_FIREBASE_AUTH_DOMAIN` | Sí | `authDomain` de la app web |
| `VITE_FIREBASE_PROJECT_ID` | Sí | `projectId` de la app web |
| `VITE_FIREBASE_APP_ID` | Sí | `appId` de la app web |
| `VITE_USE_MOCKS` / `VITE_MOCK_SESION` | No | Solo desarrollo, para probar sin servidores. Déjalas en `false` en producción |

Sin las cuatro de Firebase la página abre, pero no se puede iniciar sesión.

## Cómo ejecutarlo

### Sin Docker (desarrollo)

```bash
cp .env.example .env.local   # y llenar las variables (ver la tabla de arriba)
npm ci
npm run dev                  # http://localhost:5173
```

El puerto 5173 es el que la API permite por CORS (`CORS_ORIGINS`).

### Con Docker

```bash
docker build \
  --build-arg VITE_API_URL=http://localhost:3000 \
  --build-arg VITE_REALTIME_URL=http://localhost:3001 \
  --build-arg VITE_FIREBASE_API_KEY=... \
  --build-arg VITE_FIREBASE_AUTH_DOMAIN=... \
  --build-arg VITE_FIREBASE_PROJECT_ID=... \
  --build-arg VITE_FIREBASE_APP_ID=... \
  -t frontend .
docker run -p 5173:80 frontend
```

Los `...` son los valores de la consola de Firebase (los mismos de `.env.example`). En PowerShell escribe todo en una
sola línea, sin las barras `\`.

### Todo el sistema (frontend + API) con docker-compose

El `docker-compose.yml` vive en el repositorio `backend-api` y busca este proyecto en `../frontend`.
Ver el README de `backend-api` ("Todo el sistema").

## Videollamada (US-12)

Las personas de una sala se ven y se escuchan por **WebRTC**, en malla: cada navegador se conecta directo con
cada uno de los demás (con [simple-peer](https://github.com/feross/simple-peer)). El video y el audio no pasan por
nuestros servidores; `backend-realtime` solo pasa las señales para que los navegadores se encuentren.
El contrato de eventos está en `backend-realtime/docs/senalizacion-webrtc.md` (TS-03).

- Se entra a la videollamada al resolver los permisos: con cámara y micrófono, con uno solo o sin nada. Sin permisos
  se sigue viendo y oyendo a los demás.
- Quien entra le ofrece la conexión a los que ya estaban (`initiator: true`); los demás responden.
- Apagar la cámara no cierra las conexiones: se deja de enviar la pista y los demás ven el avatar. El micrófono
  solo se silencia.
- Si una conexión falla, esa casilla lo dice («No pudimos conectar con Ana. Reintentando…») y se rehace una vez.
- Si la videollamada está llena (6 personas por defecto), se avisa y se sigue con el chat.
- Al salir de la sala, al cerrar la pestaña o si se elimina la sala, se cierran las conexiones y se apagan la cámara
  y el micrófono.

| Archivo | Qué hace |
| --- | --- |
| `src/hooks/useVideollamada.ts` | Entrar y salir, una conexión por participante, pistas, reintentos y reconexión |
| `src/tiempoReal.ts` | Eventos `webrtc:*`, `medios:estado` y `pantalla:estado` del cliente de Socket.IO (y su versión simulada en `src/mocks`) |
| `src/components/sala/MosaicoPersonas.tsx` | Video o avatar de cada persona y su estado |
| `src/components/sala/BotonPantalla.tsx` | Botón de compartir pantalla y el motivo cuando no se puede |
| `src/components/sala/SonidoRemoto.tsx` | Audio de los demás y el botón «Activar sonido» si el navegador lo bloquea |
| `src/webrtc/simplePeer.ts` | Carga la versión para navegador de simple-peer (sin polyfills ni cambios en Vite) |

En modo simulado (`VITE_USE_MOCKS=true`) no hay otros navegadores, pero se pueden agregar participantes desde la
consola. Se conectan por WebRTC dentro de la misma pestaña y envían un dibujo:

| En la consola | Qué hace |
| --- | --- |
| `salonMock.video("Ana", { camara: true, microfono: false })` | Ana entra a la videollamada o cambia su estado |
| `salonMock.presenta("Ana")` / `salonMock.presenta("Ana", false)` | Ana empieza o deja de compartir su pantalla (su cámara sigue, en un segundo stream) |
| `salonMock.entra("Juan")` / `salonMock.sale("Juan")` | Juan entra (solo al chat) o sale de la sala |
| `salonMock.videollamadaLlena(true)` | La próxima entrada responde que la videollamada está llena |

Para ver la llegada tardía, se llaman antes de responder la ventana de permisos.

## Estados de cámara y micrófono (US-13)

- Al silenciar, la pista se queda sin sonido; al apagar la cámara, se deja de enviar. Los demás lo saben por
  `medios:estado` y ven el ícono tachado en la casilla y en la lista de participantes.
- Quien llega tarde recibe el estado de cada persona en `webrtc:entrar`, así que lo ve antes de que conecte el video.
- El lector de pantalla anuncia los cambios de los demás («Ana apagó su micrófono»), nunca los propios.
- Quien está en la sala sin entrar a la videollamada aparece como «Solo en el chat», sin íconos.

El estado se calcula en un solo lugar (`src/components/sala/estadoPersona.ts`) para el mosaico y la lista.

## Compartir pantalla (US-14)

1. El navegador abre su selector (`getDisplayMedia`, sin audio). Si se cancela, no cambia nada.
2. Se pide el turno al servidor con `pantalla:estado`. **Solo una persona comparte a la vez**: si otra ya lo hace, se
   muestra quién es y la captura se suelta.
3. Con el turno, la pantalla se agrega a cada conexión como un **segundo `MediaStream`** (`addStream`, que renegocia).
   La cámara no se toca: solo baja a unos 320 × 180 y 15 fps (`applyConstraints`), porque se verá en pequeño.
4. Al detener, desde la aplicación o desde el botón del navegador, se quita ese stream (`removeStream`) y la cámara
   vuelve a su calidad de antes. Encenderla o apagarla mientras se comparte no afecta la pantalla.

Los demás ven la pantalla completa y, en la esquina inferior derecha, la cámara de quien presenta en pequeño
(160 × 90 en computador, 96 × 54 en celular). Con la cámara apagada no hay recuadro. El criterio de aceptación pedía
solo la pantalla: mostrar ambas es una decisión del equipo.

**Cómo se sabe cuál video es la pantalla:** el id de un `MediaStream` viaja en el SDP (`msid`) y llega igual al otro
lado. Quien presenta manda el de su pantalla por el canal de datos de la conexión, `{ "tipo": "pantalla", "streamId" }`,
a cada par al compartir y cada vez que se abre una conexión nueva. El backend no interviene. Si en 2 segundos no llega,
se toma como pantalla el último stream de video recibido.

La imagen va directo entre los navegadores; el servidor solo avisa quién comparte. Quien llega tarde lo sabe por
`pares[].pantalla`, en la respuesta de `webrtc:entrar`. Si se cae la conexión mientras se comparte, al volver se pide el
turno otra vez.

**Navegadores:** Chrome, Edge, Firefox y Safari de computador, en `https` o `localhost`. Los navegadores de
**celular** no permiten compartir la pantalla: ahí el botón queda deshabilitado y lo explica, pero sí se ve la pantalla
de los demás.

## Avisos y sala en celular

Todos los avisos salen en **una sola pila**, arriba al centro del video (`src/components/sala/AvisosSala.tsx`):

1. Los **fijos** van primero y empujan el video hacia abajo: «Estás presentando tu pantalla», sin cámara ni micrófono,
   quién presenta y quién quiere entrar.
2. Los **temporales** van debajo, en orden de llegada y máximo 3: si llega otro, se va el más viejo.

Están en la misma columna con 8 px entre sí, así que no pueden taparse. Lo que ya se ve de otra forma (un micrófono
apagado, una reacción) es de tipo `anuncio`: no ocupa lugar y solo lo lee el lector de pantalla.

En celular la sala se desplaza: el video tiene alto fijo, el chat al menos 360 px y la barra de controles queda pegada
abajo. Al abrirse el teclado, el campo del chat se trae a la vista. En horizontal la barra pasa al lado derecho, para no
tapar la presentación ni el panel (variante `acostado` en `src/index.css`).

## Herramientas de la sala

| Herramienta | Dónde | Notas |
| --- | --- | --- |
| Volumen de una persona | Participantes → opciones de esa persona | Solo para ti. En iPhone solo funciona silenciar |
| Quién habla | Borde morado y barras en la casilla | El sonido se mide en tu navegador; no se graba ni se envía |
| Fijar a alguien en grande | Botón de la casilla | Solo para ti; gana sobre la pantalla compartida |
| Pantalla completa | Botón de la casilla en grande | |
| Elegir cámara y micrófono | Más opciones | El cambio se aplica sin cortar la videollamada |
| Mensajes sin leer | Pestaña Chat | Cuenta los que llegan mientras miras Participantes |
| Levantar la mano | Barra de controles o `Ctrl + Alt + H` | Todos ven el orden de llegada |
| Reacciones | Más opciones | Se ven 4 segundos sobre tu casilla |
| Atajos de teclado | `Ctrl + D` micrófono, `Ctrl + E` cámara (`⌘` en Mac) | También funcionan mientras se escribe en el chat |

## Moderar la sala (solo el anfitrión)

Desde Participantes, en las opciones de cada persona: apagar su micrófono, detener su pantalla, bajar su mano o sacarla
de la sala. Desde el menú de la sala: activar la sala de espera, para decidir quién entra.

- El servidor revisa que quien lo pide sea el anfitrión; esconder los botones es solo comodidad.
- El anfitrión puede apagar un micrófono, pero **no encenderlo**. La persona recibe un aviso y puede volver a hablar.
- Quien sale expulsado no puede volver ni recargando, ni leer el chat, hasta que el anfitrión pulse «Dejar volver».
- Quien espera no ve nada de la sala, y su cámara y su micrófono no se piden hasta que lo acepten.

Necesita las versiones de `backend-realtime` y `backend-api` con estos eventos. El contrato está en el README de
`backend-realtime`, «Participar y moderar». En modo simulado, los ganchos están en `src/mocks/tiempoReal.ts`; entra a una
sala tuya (`K7P2-91XQ`) para ser anfitrión.

## Despliegue en Vercel

1. Importar este repositorio en Vercel (framework: Vite).
2. En *Environment Variables* agregar `VITE_API_URL` con la URL pública de la API.
3. Agregar la URL de Vercel a `CORS_ORIGINS` en el servicio de Render del `backend-api`.
4. Con la integración con GitHub, cada integración a `main` despliega sola. `vercel.json` hace que
   cualquier ruta devuelva `index.html` (aplicación de una sola página).

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisa los tipos y compila para producción en `dist/` |
| `npm run preview` | Sirve `dist/` para probarlo |
| `npm run typecheck` | Solo revisa los tipos (de la app y de las pruebas e2e) |
| `npm run test:e2e` | Pruebas de punta a punta de la videollamada con Playwright (ver abajo) |

## Pruebas e2e

`npm run test:e2e` abre **tres navegadores** (Chrome con cámara y micrófono falsos), los hace ingresar con tres
cuentas de prueba, crea una sala y comprueba:

1. Los tres entran y cada uno ve dos videos remotos reproduciéndose, sin franjas y con la tercera casilla centrada.
2. Quien entra con la cámara y el micrófono bloqueados ve los pasos para habilitarlos, sigue con el chat y aun así
   ve y oye a los otros dos.
3. Al apagar la cámara los demás ven el avatar, y al encenderla otra vez el video.
4. Al silenciar el micrófono los demás ven el estado, oyen el anuncio y deja de llegarles sonido (US-13).
5. Quien sale desaparece para los otros dos.
6. Al compartir la pantalla (US-14), los otros dos reciben dos pistas de video: ven la pantalla completa, en primer
   lugar y con la etiqueta «Presentando», y la cámara de quien presenta en la esquina.
7. Apagar la cámara mientras se comparte quita el recuadro y no la pantalla; al detener se aplica el estado de la cámara.
8. Al detener desde la aplicación o desde el navegador queda una sola pista: la cámara, en su tamaño de antes.
9. Cancelar el selector no cambia nada, y un segundo intento de compartir recibe el error del servidor.
10. Quien entra tarde recibe la pantalla y la cámara de quien presenta, y ve los micrófonos silenciados.
11. Quien no tiene cámara también puede compartir su pantalla: se envía solo la pantalla.
12. Si se cae la conexión de quien presenta, al volver los demás reciben otra vez la pantalla y la cámara.
13. Si no llega el aviso de cuál stream es la pantalla, se muestra el último recibido.
14. No hay errores en la consola.

Chrome no muestra el selector de pantalla en las pruebas: entrega una pantalla falsa. Cancelarlo y el botón «Dejar de
compartir» del navegador se simulan en la prueba; con una pantalla real se revisan a mano.

Eso está en `e2e/videollamada.spec.ts`. En `e2e/sala.spec.ts` se prueban las herramientas de la sala: quién habla,
volumen por persona, fijar, cambio de micrófono, mensajes sin leer y atajos. En `e2e/avisos.spec.ts`, la pila de
avisos, la vista destacada al presentar y la sala en celular. En `e2e/moderacion.spec.ts`, las manos,
las reacciones, las acciones del anfitrión, la expulsión y la sala de espera. Las ayudas comunes están en `e2e/ayudas.ts`.

Al terminar elimina la sala de prueba.

Necesita, en local:

1. `backend-realtime` con la señalización (TS-03) en `http://localhost:3001` (`npm run dev` en ese repositorio).
2. La API: `backend-api` en local (`VITE_API_URL=http://localhost:3000`) o la de producción.
3. Tres cuentas de prueba con su perfil completo en `.env.e2e.local` (copiar `.env.e2e.example`). Ese archivo
   **nunca** se sube al repositorio (está en `.gitignore`).
4. Google Chrome instalado (o `npx playwright install chromium` y `E2E_NAVEGADOR=chromium`).

La prueba siempre levanta su propio frontend con `VITE_USE_MOCKS=false` (aunque `.env.local` diga otra cosa),
porque en modo simulado no hay servidores de verdad. Por eso el puerto 5173 debe estar libre.

```bash
cp .env.e2e.example .env.e2e.local   # y llenar las tres cuentas
npm run test:e2e                     # levanta el frontend si no está corriendo
E2E_VER=1 npm run test:e2e           # igual, pero mostrando los navegadores
```

## Flujo de trabajo en GitHub

Una rama por historia (por ejemplo `feature/TS-00-base-tecnica-frontend`), commits que explican el cambio
y nombran la historia, y un pull request por historia con descripción y capturas. Nada se programa
directo en `main`.
