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
scripts/sync.ts   sincronizador por línea de comandos
scripts/mock-api.ts  API falsa para desarrollar sin gastar consultas
drizzle/          migraciones SQL
```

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
