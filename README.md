# Golero

Plataforma de información futbolística. Next.js + MySQL, pensada para el plan
Unlimited de Hostinger.

Los datos vienen de la API de Highlightly. **Nada se inventa**: cuando un dato no
está disponible, la página lo dice.

## Cómo está armado

Una tarea programada consulta la API cada tanto y guarda todo en MySQL. Las páginas
leen únicamente de la base, así que la cantidad de visitantes no gasta consultas del
plan. Con el plan básico son 100 consultas por día y el propio código las reparte y
las frena antes de pasarse.

```
app/              páginas
components/       interfaz
lib/db/           esquema y conexión (Drizzle)
lib/api/          cliente de la API y control de consultas
lib/sync.ts       sincronizadores
lib/queries.ts    consultas que usan las páginas
lib/cuentas/      registro, ingreso, sesiones y fichas
scripts/sync.ts   sincronizador por línea de comandos
scripts/mock-api.ts  API falsa para desarrollar sin gastar consultas
drizzle/          migraciones SQL
```

## Cuentas y fichas

El registro pide correo y contraseña, nada más. Decisiones que conviene recordar:

- **Contraseñas con `scrypt`**, que viene dentro de Node. No se usó bcrypt ni argon2
  porque se compilan al instalarse y las dependencias nativas ya fallaron en este
  hosting. El formato guardado lleva los parámetros adentro (`scrypt$N$r$p$sal$clave`),
  así que se pueden subir más adelante sin invalidar las contraseñas existentes.
- **Sesiones en la base.** En la cookie viaja un valor aleatorio; en la tabla se guarda
  su sha256. Así cerrar sesión funciona de verdad y una filtración de la base no
  alcanza para hacerse pasar por nadie. La cookie es `httpOnly` y `SameSite=Lax`.
- **Las fichas no usan tarea programada.** Se guarda el saldo y la marca desde la que
  contar; el saldo se calcula al leerlo. Funciona aunque el sitio pase días sin visitas
  y no gasta un cron. Son 10 cada 8 horas, hasta 30 guardadas (`lib/cuentas/fichas.ts`).
- **`gastarFichas()` corre en una transacción con la fila bloqueada**, así dos partidas
  abiertas a la vez no pueden gastar las mismas fichas. Todavía no la usa ninguna
  pantalla: queda lista para los minijuegos.
- **El encabezado no lee la cookie a propósito.** Si lo hiciera, todas las páginas
  pasarían a generarse en cada visita y se perdería el cacheo de tablas y partidos.
  El enlace «Cuenta» es fijo y `/cuenta` decide qué mostrar.
- **Diez intentos fallidos frenan ese correo 15 minutos** (`login_attempts`).

**Olvidé mi contraseña** (`/recuperar`, `lib/cuentas/recuperar.ts`): se pide el
correo y, si hay cuenta, llega un enlace que vence a la hora y sirve una vez (en
la tabla `password_resets` queda solo su sha256). La pantalla responde lo mismo
exista o no la cuenta. Hasta 10 correos por cuenta por hora y 30 pedidos por día
por conexión. Al cambiarla se cierran todas las sesiones de esa cuenta. Los
correos salen por SMTP (`lib/correo.ts`) con `SMTP_USER` y `SMTP_PASS`
(opcionales: `SMTP_HOST`, por defecto smtp.hostinger.com; `SMTP_PORT`, 465;
`MAIL_FROM`). Sin esas variables la página avisa que no está disponible.

Lo que falta: verificar el correo al registrarse.

## Minijuegos

Primer juego: «Adiviná el resultado». Cuesta una ficha por pregunta, hay 20
segundos para escribir el resultado exacto, y se gana o pierde ELO con rankings
semanal, mensual e histórico. Además hay tres juegos de opciones (ver más abajo).

Los partidos vienen de dos lados. Los históricos están transcritos a mano en
`lib/juegos/partidos-historicos.ts` desde RSSSF y Wikipedia, con la fuente
anotada, y van a su propia tabla (`trivia_matches`) para no mezclarse ni
duplicarse con los partidos reales de las ligas, que usan otros identificadores.
`npx tsx scripts/revisar-historicos.ts` busca errores de carga y duplicados.
`/api/migrate` los vuelve a cargar en cada llamada; es idempotente.

Los otros los copia `importarDesdeApi()` desde la tabla `matches`: cada partido
ya jugado que trae la sincronización pasa al minijuego como dificultad difícil.
Corre en cada vuelta del cron y no gasta ninguna consulta de la API, porque es
una copia dentro de la misma base. Es lo que hace que el juego no sea solo de
finales y que el pozo de preguntas crezca solo.

Decisiones que conviene recordar:

- **La respuesta correcta nunca sale del servidor.** Al navegador le llegan los
  equipos, la competencia y el año; la corrección se hace en `lib/juegos/resultado.ts`.
- **La ficha se cobra al servir la pregunta, no al responder.** Si se cobrara
  después, se podría mirar la pregunta y abandonar las difíciles gratis.
- **Que se acabe el tiempo cuenta como error**, por lo mismo. Las jugadas que
  vencieron mientras el jugador no estaba se cierran cuando vuelve a entrar, así
  que no hace falta una tarea programada.
- **Hay dos relojes.** El del navegador avisa a los 20 segundos; el del servidor
  tiene 3 segundos más de margen por la demora de la red. El del servidor manda
  para rechazar respuestas tardías, y el aviso del navegador solo puede cerrar la
  jugada antes, nunca alargarla.
- **Los premios están calculados para que adivinar no convenga.** Contestar
  siempre «1-0», que es el marcador más común, da ELO negativo en las tres
  dificultades. El script de revisión lo verifica. Son un primer cálculo: cuando
  haya jugadas reales conviene ajustarlos con los porcentajes de acierto que se
  vean.
- **Los rankings nunca muestran correos.** Quien no puso nombre aparece como
  «Jugador 12».
- Las semanas y los meses se cortan con hora de Argentina, no UTC.

**El encabezado no lee la cookie.** Las fichas que se ven arriba las pide el
navegador a `/api/mi-estado` después de cargar la página. Si el encabezado leyera
la sesión en el servidor, todas las páginas pasarían a generarse en cada visita y
se perdería el cacheo de tablas, partidos y resultados. El minijuego avisa con un
evento (`golero:fichas`) cuando gasta una, para que el número baje sin recargar.

Lo que falta: más partidos históricos, y ajustar los premios cuando haya jugadas
reales para medir los porcentajes de acierto.

### Juegos de opciones

Tres juegos más, todos con el mismo motor (`lib/juegos/opciones.ts`) y una sola
tabla (`quiz_rounds`):

| Juego | Ruta | De dónde salen las preguntas |
| --- | --- | --- |
| ¿Quién ganó? | `/minijuegos/ganador` | `trivia_matches` (históricos + partidos de la API) |
| ¿Quién tiene más puntos? | `/minijuegos/tabla` | `standings`, temporada más nueva de cada competición |
| ¿De quién es esta campaña? | `/minijuegos/campana` | `standings`, equipos con 3 o más partidos |

Usan las mismas fichas y las mismas reglas de fondo que «Adiviná el resultado»
(la ficha se cobra al servir, el tiempo vencido es error, la respuesta correcta
no sale del servidor). Cada juego tiene su ELO y su ranking, separados por la
columna `juego`. Las piezas comunes (cobrar la ficha y anotar el ELO) están en
`lib/juegos/puntaje.ts`.

Decisiones que conviene recordar:

- **En «¿Quién ganó?» los equipos van en orden al azar.** En los históricos el
  ganador suele estar cargado primero (en las finales, casi siempre), y mostrarlo
  así regalaría la respuesta. Si se definió por penales, la respuesta es «Empate».
- **En los juegos de tablas nunca hay dos respuestas correctas.** No se eligen
  parejas empatadas en puntos, ni opciones con la misma campaña exacta.
- **Para agregar un juego**: sumarlo a `JUEGOS_OPCIONES` en
  `lib/juegos/opciones-reglas.ts` y escribir su generador en `GENERADORES`. La
  página, el ranking y el listado de `/minijuegos` salen solos.
- Premios y castigos están calculados para que contestar al azar dé ELO negativo;
  la cuenta está al principio de `opciones-reglas.ts`.

### Plan de Highlightly

El sitio se adapta solo al plan: cada respuesta de la API trae en sus
cabeceras el límite diario y lo que queda, y eso se guarda en `api_budget`
(`anotarCabeceras` en `lib/api/budget.ts`). `HIGHLIGHTLY_DAILY_LIMIT` es solo
el punto de partida.

Desde 1.000 consultas diarias (`PLAN_GRANDE` en `lib/planificador.ts`):

- Los partidos se piden liga por liga, no con la consulta general del día.
- Cada vuelta del cron corre todas las tareas atrasadas (hasta 45 segundos),
  no una sola. Con el cron cada minuto, el vivo se refresca a cada minuto.
- Las cuotas por tarea son partes del límite (`PARTES`), no números fijos.

## Amigos, perfiles y desafíos

- **Usuario público**: cada cuenta puede elegir uno (`users.username`, único, minúsculas/números/guion bajo, 3–20). Sin usuario no hay perfil ni amigos. Se elige en `/cuenta`.
- **Amigos** (`friendships`): solicitud y aceptación; una fila por pareja con el id menor primero. Perfil público en `/perfil/[usuario]` (usuario, equipo, puntajes, desafíos); `/amigos` administra todo.
- **Desafíos con amigos** (`duels`, `duel_rounds`, `duel_answers`; solo desde `/amigos` y los perfiles): 1 contra 1 en vivo, 10 rondas, sin fichas y sin mover el ELO. Se elige el tipo al desafiar (`duels.kind`): **Escudos** (escribir el equipo, 15 s) y de opciones, con 20 s por pregunta y datos reales de la base: **¿Quién ganó?**, **¿Quién tiene más puntos?**, **¿De quién es esta campaña?** y **Mixto** (reusan los generadores de `lib/juegos/opciones.ts`; la respuesta correcta queda en `duel_rounds.correct_id` y no sale hasta cerrar la ronda). Acertar da 100 y la rapidez suma hasta 50.
- **Cómo funciona el en vivo**: no hay procesos aparte. Cada jugador consulta `GET /api/duelos/[id]` cada 1,2 s; el servidor bloquea la fila del desafío, pone al día lo vencido (cierra la ronda, pasa a la siguiente, termina) y responde. La respuesta correcta sale recién al cerrarse la ronda. Reglas en `lib/duelos/reglas.ts`, motor en `lib/duelos/motor.ts`.
- **Avisos**: `AvisoDesafio` (en el layout) consulta `/api/duelos/pendientes` cada 6 s con la pestaña visible y solo si hay sesión.
- Al borrar la cuenta se borran amistades y desafíos.

## Fichas, regalos y misiones

- Las fichas se recargan solas (10 cada 8 horas) **hasta 30**. El tope solo frena la recarga: los regalos y las misiones pueden dejar el saldo por encima y esas fichas no se pierden; la recarga se reanuda cuando el saldo baja de 30. Todo en `lib/cuentas/fichas.ts`; para sumar fichas hay que usar `acreditarFichas` (`lib/cuentas/usuarios.ts`).
- **Regalo de bienvenida**: `/api/migrate` aplica una sola vez (marca en la tabla `_regalos`) +10 fichas a cada cuenta existente. Es idempotente.
- **Carrera de futbolista** (`career_runs`, `career_results`, `lib/carrera/`): gratis, sin fichas. Se empieza a los 16 con valoración 60 y tres ofertas de clubes de la segunda división del país elegido (hay semillas de B para Argentina, Brasil, Inglaterra, España, Italia, Alemania, Francia, Portugal, Países Bajos, Uruguay, Chile y Colombia; si falta, salen los más flojos del país o de otras ligas); cada oferta trae contrato de 1 a 3 años; la carrera termina a los 36. Los clubes son reales (salen de las tablas de la base; su fuerza = liga + puesto) pero los goles y la valoración se **simulan**: es un juego. Todo el estado y el azar viven en el servidor; al empezar se elige país, posición (portero suma salvadas, vallas y Guante de Oro) y dorsal; hay títulos de liga, Champions, Europa League, Libertadores y Sudamericana, Balón y Bota de Oro, y convocatoria a la selección desde 83 (Mundial, y Copa América o Eurocopa según el país). El ranking suma aporte + 5 por punto de valoración máxima sobre 60 + títulos y premios. Las reglas puras están en `lib/carrera/reglas.ts`.
- **Predicciones de partidos** (`match_predictions`, `lib/predicciones/`): en la página de cada partido se predice el marcador hasta que arranca (se puede cambiar). Al terminar, acertar el resultado exacto da 3 fichas, una sola vez: la liquidación marca `settled_at` y acredita en la misma transacción. Se liquida cuando el usuario carga cualquier página (`/api/mi-estado`) o el partido (`/api/prediccion/[id]`). Cuenta el marcador de la API, sin penales.
- **Misiones** (`lib/misiones/`): diarias y semanales, siempre de acertar (preguntas de los minijuegos y escudos de los desafíos). El progreso se calcula desde `quiz_rounds`, `game_rounds` y `duel_answers`/`duels`; reclamar guarda una fila en `mission_claims` (clave única por usuario, misión y período) y suma las fichas en la misma transacción, así no se cobra dos veces. Días y semanas cortan con hora de Argentina.

## Desarrollo

```bash
npm install
cp .env.example .env            # y completar los valores
npm run db:migrate              # crea las tablas
npx tsx scripts/mock-api.ts 4010 &   # API falsa, datos inventados
npm run dev                     # http://localhost:3000
```

Con `HIGHLIGHTLY_BASE_URL=http://127.0.0.1:4010` se trabaja contra la API falsa y no
se gasta ni una consulta del plan real.

Para cargar datos de prueba:

```bash
npx tsx scripts/sync.ts --task=discover   # busca los ids de las competiciones
npx tsx scripts/sync.ts --task=matches    # partidos del día
npx tsx scripts/sync.ts --task=standings  # una tabla de posiciones
npx tsx scripts/sync.ts --task=live       # refresca los partidos en curso
npx tsx scripts/sync.ts --task=auto       # decide solo
```

## Variables de entorno

| Variable | Para qué sirve |
| --- | --- |
| `DATABASE_URL` | `mysql://usuario:clave@127.0.0.1:3306/base`. Nunca `localhost`: puede resolver a IPv6 y el usuario de la base no tiene ese permiso. |
| `HIGHLIGHTLY_API_KEY` | La clave de la API. Solo en el servidor; jamás en el código ni en el repositorio. |
| `HIGHLIGHTLY_BASE_URL` | `https://soccer.highlightly.net` en producción. |
| `HIGHLIGHTLY_DAILY_LIMIT` | Consultas por día del plan contratado (100 en el básico). |
| `CRON_SECRET` | Una frase larga al azar que protege `/api/cron`. |

## Publicar en Hostinger

1. Subir el código a un repositorio de GitHub.
2. En hPanel, crear un sitio Node.js apuntando al repositorio.
3. Crear la base de datos MySQL y anotar sus datos.
4. Cargar las variables de arriba en la configuración del sitio.
5. Desplegar y después correr las migraciones una vez.
6. Configurar las tareas programadas (abajo).

Límites del plan que condicionan el diseño y conviene no olvidar: no hay WebSockets
entrantes, ni procesos permanentes, ni Redis; cada petición se corta a los 120
segundos y las tareas programadas corren en hora UTC.

## Tareas programadas

La forma más simple es que el cron llame a una ruta protegida del propio sitio, así
usa las variables de entorno que ya tiene cargadas:

```
curl -s "https://golero.net/api/cron?task=auto" -H "x-cron-key: EL_VALOR_DE_CRON_SECRET"
```

Sugerencia de frecuencia, dentro de las 100 consultas diarias:

| Cuándo | Tarea | Para qué |
| --- | --- | --- |
| Cada 15 minutos | `auto` | Refresca lo que esté en juego o los partidos del día |
| Una vez por día | `standings` | Rota las tablas de posiciones |

`auto` nunca gasta más de lo que queda y respeta una reserva para reintentos. El
reparto por tarea está en `scripts/sync.ts` (constante `CUOTAS`).

## Verificar

```bash
npm run build          # compila
npx tsc --noEmit       # revisa tipos
```

La respuesta de `/api/cron` y la tabla `sync_runs` muestran qué se sincronizó, cuántas
consultas costó y qué falló. La tabla `api_budget` lleva la cuenta del día.


### Fantasy Golero (`/minijuegos/fantasy`)

Sin dinero ni mercado. Primero se elige una de 5 formaciones (`FORMACIONES` en `reglas.ts`); equipo de 11 más DT: al tocar un lugar vacío se sortean 5 opciones del puesto (`lib/fantasy/fantasy.ts`, `ofertasDe`), con probabilidad que cae rápido con la media (`pesoMedia`), y quedan guardadas en el equipo hasta que se elige; lo elegido es fijo (solo se puede borrar todo). Los jugadores y sus puestos salen de las formaciones reales (`team_players`); la **media (60 a 99) la calcula Golero** (nivel del club/liga + cuánto juega). Los DT son una lista de Golero (`lib/fantasy/dts.ts`) con valoración estimada. **Química** (0 a 3 por titular, 33 el equipo): por liga, 1 (solo), 2 (dos titulares de su liga) o 3 (tres o más); +1 por compañero de club (hasta +2); +1 si el DT es de su liga o del país de su club. Las 5 opciones salen al azar, de Europa y Sudamérica y de ligas distintas. **Valoración final** = promedio de media + química, más un aporte del DT; se guarda en `fantasy_teams.points` para el ranking.

**Torneo offline** (`/minijuegos/fantasy/torneo`, `lib/fantasy/torneo.ts`): con el equipo completo, 2 partidos de fase inicial (clasifica con 3 puntos o más), octavos, cuartos, semifinal y final contra equipos históricos (`historicos.ts`: nombre, año y valoración estimada por Golero). Resultado simulado por diferencia de valoración; penales si hay empate en eliminación. Empezar el torneo cuesta 1 ficha (`cobrarFicha`, misma transacción que crea el torneo); salir campeón da 3 (`acreditarFichasTx`, una sola vez al registrar el resultado). Al empezar el torneo el equipo se vacía (formación incluida) y no hay botón de borrar. El ranking sale de `fantasy_resultados`. Tablas: `fantasy_teams`, `fantasy_torneos`, `fantasy_resultados`. (`fantasy_settled` quedó sin uso.) Próximas etapas: duelos online con amigos y ligas de amigos.

## Campeones y títulos

Cada liga tiene una sección «Campeones» y cada club o selección un apartado
«Títulos». Los títulos se cuentan desde las mismas listas de campeones, así las
dos páginas nunca se contradicen.

- Los datos están en `lib/campeones/datos.json`; las páginas no consultan nada afuera.
- Los arma `NODE_USE_ENV_PROXY=1 npx tsx scripts/campeones.ts`: toma de Wikidata los
  ganadores de cada temporada y, para las competiciones con huecos o errores en
  Wikidata, usa las listas de Wikipedia de `lib/campeones/manual.json` (cada una
  con la dirección de su página). Las correcciones a mano de Wikidata están al
  final del script (`QUITAR`, `NOTAS`).
- Casi todas las listas salen de Wikipedia (Wikidata tenía errores, como Bucaramanga
  campeón de la Libertadores 1998). Los scripts de Python que leen las tablas están en
  `scripts/campeones-wikipedia/` (Wikipedia limita los pedidos: bajan el wikitexto de
  muchas páginas en una sola consulta). Además de las competiciones de Golero se cuentan
  como títulos la Recopa, las supercopas (Europa, Argentina, España, Italia, Alemania,
  Inglaterra, Francia, Portugal, Países Bajos), el Mundial de Clubes con la Copa
  Intercontinental 1960-2004, las copas viejas de Conmebol y las copas nacionales viejas
  de Argentina; esas listas llevan `nombre` porque no tienen página propia.
- El campeón se vincula con su club en Golero por el id de Wikidata
  (`team_wikidata.qid`); las selecciones, por el nombre del país.
- Hay que volver a correrlo al terminar las temporadas para sumar los campeones nuevos.

## Instagram automático

`lib/instagram/publicar.ts` corre en cada vuelta del cron (`task=auto`) y publica
en Instagram apenas pasa algo: campeones, resultados finales y previas de los
equipos grandes (`lib/instagram/grandes.ts`), goles en vivo como historias y una
promoción del sitio por día. Cada cosa se publica una sola vez (tabla
`instagram_posts`). Las imágenes las dibuja `app/ig/[tipo]/[id]` y tienen que ser
públicas, porque Instagram las descarga.

| Variable | Para qué |
| --- | --- |
| `IG_USER_ID` | Id de la cuenta profesional de Instagram. |
| `IG_ACCESS_TOKEN` | Token con permiso `instagram_business_content_publish`. Con Instagram Login dura 60 días y el sitio lo renueva solo cada 20 (lo guarda en la tabla `ajustes`). |
| `IG_GRAPH_HOST` | `graph.instagram.com` (por defecto, Instagram Login) o `graph.facebook.com` (token de una página de Facebook). |
| `IG_MAX_POR_DIA` / `IG_MAX_HISTORIAS` | Tope en 24 horas: 12 publicaciones y 15 historias por defecto. |
| `IG_ACTIVO` | `0` lo pausa sin borrar nada. |

**Alternativa sin app de Meta:** con `MAKE_WEBHOOK_URL` (un webhook de Make.com),
Golero le manda a Make `{ imagen, texto, tipo, clave }` por cada publicación y un
escenario de Make («Custom webhook» → «Instagram for Business: Create a Photo
Post», con Photo URL = `imagen` y Caption = `texto`) la sube. Por esta vía no van
las historias de goles.

Sin `MAKE_WEBHOOK_URL` ni `IG_USER_ID` e `IG_ACCESS_TOKEN` no hace nada. El estado y los errores se ven
en el panel de administración.
