# Documento de Diseño Técnico — Agente de Actividad Diaria

## 1. Objetivo del proyecto

Construir un agente nativo de Devin en TypeScript que, de forma programática, recopile la actividad diaria de un usuario a partir de las herramientas de trabajo que utiliza. El agente consolidará reuniones, tareas en progreso con comentarios y registros de tiempo en un único objeto `DailyActivity`, sin realizar procesamiento adicional ni generar reportes en el MVP.

## 2. Alcance del MVP

El MVP debe ser capaz de:

- Solicitar y almacenar credenciales/secretos de forma segura.
- Conectarse a tres fuentes de datos:
  - **Google Calendar**: listar reuniones del día solicitado mediante la API oficial.
  - **Jira Cloud**: obtener tareas en estado "En proceso" y, opcionalmente en el futuro, sus comentarios, utilizando el **MCP oficial de Atlassian**.
  - **Tempo**: obtener los worklogs asociados a tareas de Jira (mecanismo a evaluar posteriormente).
- Normalizar y consolidar la información recuperada en un único objeto `DailyActivity`.
- Ser invocado desde cualquier entrypoint: CLI, cron, MCP, otro agente, API, etc.

Fuera del MVP:

- Reportes, análisis con IA, modelos de lenguaje, generación de resúmenes.
- Interfaz web, persistencia en base de datos, notificaciones, multiusuario.
- Autenticación delegada a servidor.
- Implementación propia de Jira REST; **Jira se consume exclusivamente mediante MCP**.

## 3. Arquitectura propuesta

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  Entrypoints: CLI │ cron │ MCP │ API │ Otro agente                          │
└───────────────────────────────┬─────────────────────────────────────────────┘
                                │
                                ▼
                       ┌─────────────────┐
                       │ ActivityCollector│
                       │   (motor core)   │
                       └────────┬────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐      ┌───────────────┐      ┌───────────────┐
│ CalendarClient│      │AtlassianProvider│    │  TempoClient  │
│   (API REST)  │      │    (MCP)       │      │  (a evaluar)  │
└───────┬───────┘      └───────┬───────┘      └───────┬───────┘
        │                      │                      │
        └──────────────────────┼──────────────────────┘
                               ▼
                      ┌─────────────────┐
                      │   DailyActivity │
                      │      DTO        │
                      └─────────────────┘
```

La arquitectura separa el motor de sus puntos de invocación. Cada proveedor encapsula una fuente de datos:

- **API Providers**: implementaciones REST/HTTP propias para servicios sin MCP confiable disponible (e.g. Google Calendar).
- **MCP Providers**: adaptadores que invocan un MCP confiable (e.g. AtlassianProvider para Jira Cloud).

`ActivityCollector` orquesta la ejecución, aplica normalización y devuelve el objeto `DailyActivity`. Los entrypoints son consumidores que deciden qué hacer con el resultado.

## 4. Tipos de proveedores

### API Providers

Responsables de integrar un servicio directamente con sus APIs REST/HTTP cuando no existe un MCP adecuado.

- Implementan autenticación propia.
- Realizan y controlan las llamadas HTTP.
- Transforman respuestas de la API en entidades de dominio.
- Son responsables del manejo de rate limits, paginación y errores de red.

**Ejemplos en este proyecto**:

- `GoogleAuthProvider` + `CalendarClient` para Google Calendar.
- `TempoClient` si finalmente se decide implementar directamente (a evaluar).

### MCP Providers

Responsables de encapsular las operaciones que el agente realiza a través de un MCP confiable.

- No implementan llamadas HTTP directas.
- Traducen requisitos del dominio en invocaciones al MCP.
- Reciben el resultado del MCP y lo convierten en entidades de dominio.
- Son delgados: la complejidad de autenticación, transporte y rate limits reside en el MCP.

**Ejemplos en este proyecto**:

- `AtlassianProvider` para Jira Cloud.

## 5. Componentes principales

| Componente          | Responsabilidad                                                                    |
| ------------------- | ---------------------------------------------------------------------------------- |
| `ActivityCollector` | Coordina la invocación de los providers y construye el objeto `DailyActivity`.     |
| `CalendarClient`    | Consulta eventos de Google Calendar para una fecha.                                |
| `AtlassianProvider` | Encapsula operaciones de Jira Cloud a través del MCP oficial de Atlassian.         |
| `TempoClient`       | Recupera worklogs (mecanismo a evaluar: API directa o MCP si existe).              |
| `Config`            | Lee configuración y secretos desde variables de entorno o archivo de credenciales. |
| `AuthManager`       | Gestiona tokens OAuth, refresh tokens y cabeceras de autenticación.                |
| `Logger`            | Registra eventos, errores y trazas sin exponer secretos.                           |

## 6. AtlassianProvider

`AtlassianProvider` es el encargado de interactuar con Jira Cloud sin implementar HTTP. Delega las operaciones en el **MCP oficial de Atlassian** disponible en Devin.

**Responsabilidades**:

- Recibir parámetros del dominio (JQL, clave de issue, etc.).
- Invocar la operación correspondiente del MCP de Atlassian.
- Mapear la respuesta del MCP a entidades de dominio (`Task`, `TaskComment`).
- No construir requests HTTP, no gestionar tokens ni parsear JSON de REST.

**Operaciones del MCP que se utilizarán inicialmente**:

| Operación MCP                                | Propósito                                 | Entrada                  | Salida                     |
| -------------------------------------------- | ----------------------------------------- | ------------------------ | -------------------------- |
| `search_jira_issues` (o equivalente del MCP) | Buscar issues mediante JQL.               | `jql`, `fields`, `limit` | Lista de issues resumidos. |
| `get_jira_issue` (o equivalente del MCP)     | Obtener el detalle de un issue por clave. | `issueKey`               | Issue completo.            |
| (futuro) `get_jira_issue_comments`           | Obtener los comentarios de un issue.      | `issueKey`               | Lista de comentarios.      |

**Criterios de búsqueda para el MVP**:

- Issues asignados al usuario autenticado.
- Estado `En proceso` o `Comments`.
- JQL equivalente: `assignee = currentUser() AND status IN ("En proceso", "Comments")`.

**Salida**:

- `Promise<Task[]>` para búsquedas.
- `Promise<Task>` para obtención de un issue.

## 7. Flujo completo de ejecución

1. **Invocación**: un entrypoint llama a `ActivityCollector.collect(date)`, pasando la fecha objetivo.
2. **Carga de configuración**: se leen credenciales, client IDs, secrets y tokens desde variables de entorno.
3. **Autenticación**: cada proveedor inicializa su autenticación.
   - Google Calendar: `OAuth2Client` mediante `OAuth2GoogleAuthProvider`.
   - Jira: MCP de Atlassian (autenticación gestionada por Devin/MCP).
   - Tempo: a evaluar.
4. **Google Calendar**:
   - `CalendarClient.getMeetings(date)` llama a `events.list`.
   - Filtrar eventos cancelados.
   - Convertir a `Meeting`.
5. **Jira Cloud**:
   - `AtlassianProvider.searchTasks(jql)` invoca el MCP para buscar issues.
   - Convertir a `Task`.
   - (futuro) `AtlassianProvider.getTaskComments(issueKey)` para comentarios.
6. **Tempo**:
   - (a evaluar) `TempoClient.getWorklogs(...)` o MCP equivalente.
   - Convertir a `TimeEntry`.
7. **Consolidación**:
   - `ActivityCollector` une reuniones, tareas y time entries en un único `DailyActivity`.
   - Resolver referencias (`TimeEntry` -> `Task`).
8. **Retorno**:
   - Devolver el objeto `DailyActivity` al invocador.
   - El entrypoint decide cómo consumirlo.
9. **Finalización**:
   - Registrar estado y errores.
   - Almacenar tokens actualizados si aplica.

## 8. APIs / Integraciones necesarias

| Servicio        | Tipo de proveedor | Integración              | Propósito                 |
| --------------- | ----------------- | ------------------------ | ------------------------- |
| Google Calendar | API Provider      | Google Calendar API v3   | Listar reuniones del día. |
| Jira Cloud      | MCP Provider      | MCP oficial de Atlassian | Buscar y obtener tareas.  |
| Tempo           | Por evaluar       | API v4 o MCP si existe   | Obtener worklogs diarios. |

Nota: `AtlassianProvider` no realiza llamadas REST propias; delega en el MCP de Atlassian.

## 9. Métodos de autenticación

### Google Calendar API

- **Método recomendado**: OAuth 2.0 de Google con flujo de código de autorización.
- **Configuración necesaria**:
  - Proyecto y credenciales en [Google Cloud Console](https://console.cloud.google.com/).
  - Tipo de cliente: aplicación de escritorio (Desktop app) o aplicación web.
  - Scope: `https://www.googleapis.com/auth/calendar.readonly`.
- **Almacenamiento**: guardar `refresh_token` y `access_token` en el entorno local; el motor refresca el `access_token` automáticamente.

### Jira Cloud (MCP Atlassian)

- **Método**: MCP oficial de Atlassian gestionado por Devin.
- **Configuración necesaria**:
  - Conectar el MCP de Atlassian/Jira en el entorno de Devin.
  - Verificar que el usuario autenticado tenga acceso al sitio de Jira Cloud.
- **Nota**: el agente no gestiona tokens, cabeceras `Basic` ni endpoints REST. La autenticación y autorización las resuelve el MCP.

### Tempo

- **Método**: a evaluar. Puede ser API token si no existe MCP, u OAuth/Atlassian si el MCP lo cubre.

**Recomendación general de seguridad**:

- Nunca almacenar tokens en el código.
- Usar variables de entorno o un gestor de secretos del sistema operativo.
- Rotar tokens y usar permisos de lectura únicamente.

## 10. Librerías recomendadas

| Propósito               | Librería                   | Justificación                                                     |
| ----------------------- | -------------------------- | ----------------------------------------------------------------- |
| Google APIs             | `googleapis`               | Cliente oficial y mantenido para Calendar, OAuth y autenticación. |
| Fechas y zonas horarias | `date-fns` + `date-fns-tz` | Manipulación robusta de rangos de tiempo y zonas horarias.        |
| Configuración           | `dotenv`                   | Cargar variables de entorno en desarrollo.                        |
| Logging                 | `pino` o `winston`         | Logs estructurados sin exponer secretos.                          |
| Validación de tipos     | `zod`                      | Validar respuestas y configuración en runtime.                    |
| Testing                 | `vitest` o `jest`          | Pruebas unitarias e integración de providers con mocks.           |
| TypeScript              | `typescript`, `tsx`        | Compilación y ejecución directa de TypeScript.                    |

## 11. Riesgos o limitaciones conocidas

- **Vencimiento de tokens**: Google `access_token` expira; se refresca automáticamente. Jira utiliza MCP, por lo que el agente no gestiona tokens.
- **Rate limits**:
  - Google Calendar: cuotas por proyecto y usuario.
  - Jira MCP: limitado por el MCP y por las políticas de Atlassian.
  - Tempo: límites específicos de la integración elegida.
- **Paginación**: Google Calendar puede devolver eventos paginados; el MCP de Atlassian también puede paginar.
- **Disponibilidad del MCP**: si el MCP de Atlassian no está disponible o no expone una operación necesaria, se podría reevaluar volver a un API Provider temporal.
- **Cambios en APIs / MCPs**: el dominio está protegido por los providers, por lo que un cambio de integración no afecta `DailyActivity`.
- **Almacenamiento local de tokens**: aplica solo a Google en el MVP; Jira no requiere almacenar tokens.
- **Privacidad de datos**: evitar loguear contenido de reuniones o comentarios.

## 12. Estructura propuesta del proyecto

```text
.
├── .env.example
├── README.md
├── package.json
├── tsconfig.json
├── src/
│   ├── engine.ts                  # Punto de entrada del motor
│   ├── activityCollector.ts       # Coordina providers y construye DailyActivity
│   ├── types/
│   │   ├── calendar.ts            # Tipos específicos de Google Calendar
│   │   └── tempo.ts               # Tipos específicos de Tempo
│   ├── auth/
│   │   ├── googleAuthProvider.ts  # Autenticación de Google
│   │   └── tempoAuth.ts           # (a definir)
│   ├── clients/
│   │   ├── calendar.ts            # CalendarClient (API REST)
│   │   └── tempo.ts               # TempoClient (a evaluar)
│   ├── providers/
│   │   └── atlassianProvider.ts   # AtlassianProvider (MCP)
│   ├── config.ts                  # Carga de variables y validación
│   └── utils/
│       ├── logger.ts
│       └── date.ts
├── entrypoints/
│   ├── cli.ts                     # Ejemplo de invocación desde consola
│   ├── cron.ts                    # Ejemplo de invocación programada
│   ├── mcp.ts                     # Ejemplo de invocación desde un MCP
│   ├── api.ts                     # Ejemplo de invocación desde un endpoint HTTP
│   └── agent.ts                   # Ejemplo de invocación desde otro agente
├── scripts/
│   ├── auth-google.ts             # Script de setup OAuth para Google
│   ├── verify-google-auth.ts      # Verifica autenticación de Google
│   ├── test-calendar.ts           # Prueba de CalendarClient
│   └── test-atlassian.ts          # Prueba de AtlassianProvider
└── tests/
    ├── clients/
    ├── providers/
    └── services/
```

**Convenciones propuestas**:

- Un archivo por provider, con interfaz común `Provider`.
- Cada provider recibe su configuración y devuelve datos normalizados.
- `API Providers` heredan autenticación y transporte propios.
- `MCP Providers` son delgados: reciben un contexto o instancia MCP, traducen parámetros y mapean resultados.
- `ActivityCollector` no conoce detalles de APIs ni de MCPs; opera sobre los DTOs devueltos por los providers.
- Los entrypoints son orquestadores externos; cada uno decide cómo consumir el `DailyActivity` resultante.

## 13. Futuras extensiones

Posteriormente se incorporará una capa de inteligencia artificial encargada de interpretar el objeto `DailyActivity`. Esta capa podrá:

- Generar reportes automáticos a partir de la actividad consolidada.
- Responder preguntas del usuario sobre su día, reuniones, tareas y tiempo registrado.
- Asistir al usuario en la planificación, priorización o redacción de actualizaciones.
- Alimentar otros agentes o sistemas con un resumen semántico de la actividad.
