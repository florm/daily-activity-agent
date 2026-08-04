# Contratos internos del dominio — Daily Activity Agent

## Cambios respecto a la versión anterior

- `DailyRequest` dejó de clasificarse como value object de dominio; ahora es un **Application DTO / Command**.
- `CollectedActivity` se movió fuera del dominio y se clasifica como **Application Layer**.
- Se separó `DailyValidator` de `CollectedActivityValidator`:
  - `CollectedActivityValidator` vive en **Application Layer** y valida datos externos.
  - `DailyValidator` vive en **Domain Layer** y valida invariantes del agregado `Daily`.
- Se amplió `Task` con `status` para permitir validaciones de estados activos, bloqueantes y finales.
- `OutputFormatter` se movió a **Presentation Layer**.
- Se agregó `AgentConfig` como modelo explícito de **Application Configuration**.
- Se actualizó el flujo general, los diagramas y la arquitectura en capas.

---

## 1. `DailyRequest`

### Clasificación

**Application DTO / Command**

### Propósito

Representa la intención de ejecución de generar una Daily. Se recibe desde un `Entrypoint` y transporta las fechas necesarias para coordinar la recolección de datos.

No es un concepto del negocio, sino un mensaje de entrada del caso de uso.

### Estructura conceptual

```text
DailyRequest {
  targetDate: Date   // fecha de la Daily solicitada (hoy)
  worklogDate: Date  // último día hábil trabajado
}
```

### Responsabilidad

- Explicar al motor qué día se desea reportar y de qué día se deben consultar los worklogs.
- Evitar ambigüedades entre "hoy" y "último día hábil".

### Consumidores

- `Engine` lo crea a partir del comando del usuario.
- `ActivityCollector` lo recibe y lo pasa a cada client.
- `CalendarClient` utiliza `targetDate`.
- `TempoClient` utiliza `worklogDate`.
- `JiraClient` no recibe fechas; consulta estado actual.

---

## 2. `AgentConfig`

### Clasificación

**Application Configuration**

### Propósito

Representa la configuración externa del agente, cargada desde `agent-config.yaml`. Las reglas configurables no deben estar hardcodeadas en el dominio ni en la aplicación.

### Estructura conceptual

```text
AgentConfig {
  jira: {
    activeStatuses: string[]
    blockerStatuses: string[]
  }
  calendar: {
    excludedMeetings: string[]
  }
  output: {
    format: string   // ej. 'daily'
  }
}
```

### Responsabilidad

- Proveer los estados activos y bloqueantes de Jira.
- Proveer la lista de reuniones excluidas.
- Permitir ajustar el formato de salida sin tocar código.

### Consumidores

- `Engine` lo carga y lo propaga.
- `JiraClient` lo consume para construir JQL.
- `ActivityCollector` lo pasa a los clients.
- `DailyBuilder` lo utiliza para aplicar reglas de negocio.
- `DailyValidator` lo utiliza para validar invariantes.

### Relación con `DAILY_RULES.md`

`DAILY_RULES.md` describe qué reglas deben cumplirse. `AgentConfig` materializa los valores concretos de esas reglas (por ejemplo, los nombres exactos de estados y reuniones excluidas). Esto permite que el mismo motor funcione con distintas configuraciones sin modificar la lógica.

---

## 3. `CollectedActivity`

### Clasificación

**Application Layer**

### Propósito

Es el objeto intermedio que `ActivityCollector` produce. Contiene los datos crudos recolectados desde cada fuente externa, antes de aplicar cualquier regla de negocio. Su lugar es la capa de aplicación porque es un DTO de transporte entre clients externos y el dominio.

### Estructura conceptual

```text
CollectedActivity {
  meetings: Meeting[]
  activeTasks: Task[]
  blockedTasks: Task[]
  worklogs: TimeEntry[]
  resolvedTasks: Map<string, Task>   // issue.id (Tempo) -> Task (Jira)
}
```

### Qué información contiene

- `meetings`: todas las reuniones obtenidas de Google Calendar para `targetDate`, sin filtrar.
- `activeTasks`: tareas en estados activos obtenidas de Jira.
- `blockedTasks`: tareas en estados bloqueantes obtenidas de Jira.
- `worklogs`: registros de tiempo del día `worklogDate` obtenidos de Tempo.
- `resolvedTasks`: mapa de resolución de `issue.id` (numérico) a objetos `Task` con `key` y `title`.

### Qué información NO debe contener

- No debe contener el agregado `Daily`.
- No debe contener `PlannedItem`.
- No debe contener textos formateados, respuestas como `Sin actividad registrada` o `No`.
- No debe contener reglas de negocio aplicadas (deduplicación, ordenamiento, exclusión de reuniones).
- No debe decidir qué tarea es trabajo realizado, planificado o bloqueo.

### Relación con `DailyBuilder`

```text
CalendarClient
JiraClient
TempoClient
        |
        v
CollectedActivity
        |
        v
DailyBuilder
        |
        v
Daily
```

`DailyBuilder` recibe `CollectedActivity` y lo transforma en `Daily` aplicando las reglas de negocio.

---

## 4. `Task`

### Clasificación

**Domain Entity**

### Propósito

Representa una tarea de trabajo del usuario. Es una entidad porque se identifica por `id` y `key`.

### Estructura conceptual

```text
Task {
  id: string
  key: string
  title: string
  status: string
  externalUrl?: string
}
```

### Campos

- `id`: identificador técnico del issue en Jira.
- `key`: identificador legible (por ejemplo `INT0012-5109`).
- `title`: resumen o título de la tarea.
- `status`: nombre exacto del estado en Jira. Es obligatorio para permitir validaciones.
- `externalUrl`: enlace al issue (opcional).

### Por qué incluir `status`

Las reglas de negocio necesitan conocer el estado para validar:

- si una tarea es activa;
- si una tarea es bloqueante;
- si una tarea está finalizada y no debe aparecer en `workDone`;
- si una tarea cumple con los estados configurados en `AgentConfig`.

`status` es un string intencionalmente libre para evitar acoplar el dominio a los estados de una instancia de Jira específica. El dominio no interpreta el estado; `DailyBuilder` y `DailyValidator` lo comparan contra `AgentConfig`.

---

## 5. `Daily` aggregate

### Clasificación

**Domain Aggregate Root**

### Propósito

`Daily` es el agregado raíz del dominio. Representa el resultado completo de la actividad diaria, listo para ser formateado o consumido por otra capa.

### Estructura conceptual

```text
Daily {
  date: Date                    // targetDate
  previousBusinessDay: Date     // worklogDate
  workDone: Task[]              // tareas con worklogs el día trabajado
  planned: PlannedItem[]        // tareas activas + reuniones del día
  blockers: Task[]              // tareas en estados bloqueantes
}
```

### Por qué representa el resultado del dominio

`Daily` contiene únicamente conceptos del negocio: tareas, reuniones, bloqueos, trabajo realizado y trabajo planificado. No contiene respuestas de APIs, tokens, JSON ni detalles de infraestructura.

Es el único objeto que `OutputFormatter` necesita para generar el texto final.

### Invariantes que debe cumplir

- `workDone` no contiene tareas duplicadas.
- `workDone` no contiene tareas en estados finales.
- `workDone` está ordenado por el `startedAt` del primer worklog de cada tarea.
- `planned` no contiene reuniones excluidas.
- `planned` no contiene tareas duplicadas con respecto a `workDone` o `blockers`.
- `blockers` contiene tareas cuyo `status` pertenece a los estados bloqueantes configurados.
- Cada `TimeEntry` que alimentó `workDone` tenía una tarea resuelta.
- `date` siempre es posterior o igual a `previousBusinessDay`.

---

## 6. `PlannedItem`

### Clasificación

**Domain Value Object**

### Propósito

`PlannedItem` representa un elemento del trabajo planificado para el día. La sección `¿En qué planeas trabajar hoy?` puede contener tareas Jira y reuniones, y cada uno se formatea diferente.

### Estructura conceptual

`PlannedItem` es una unión discriminada:

```text
PlannedItem = PlannedTask | PlannedMeeting

PlannedTask {
  kind: 'task'
  task: Task
}

PlannedMeeting {
  kind: 'meeting'
  meeting: Meeting
}
```

### Diferenciación visual

- `PlannedTask` se formatea como `- [KEY] Título`.
- `PlannedMeeting` se formatea como `- [SESIONES] Nombre de la reunión`.

### Por qué unir los tipos

Permite mantener `planned` como una única lista ordenada, respetando el orden natural en que se presentará al usuario. Evita duplicar lógica de renderizado y conserva el tipo seguro.

---

## 7. Interfaces de componentes internos

### `ActivityCollector`

#### Clasificación

**Application Service**

#### Responsabilidad

- Recibir `DailyRequest` y `AgentConfig`.
- Invocar `CalendarClient`, `JiraClient` y `TempoClient`.
- Esperar todas las respuestas.
- Resolver `issue.id` a `Task` cuando sea necesario (delegando en `JiraClient`).
- Devolver `CollectedActivity` sin aplicar reglas de negocio.

#### Contrato conceptual

```text
ActivityCollector {
  collect(request: DailyRequest, config: AgentConfig): Promise<CollectedActivity>
}
```

#### Qué NO hace

- No filtra reuniones.
- No deduplica tareas.
- No ordena worklogs.
- No construye `Daily`.

---

### `CollectedActivityValidator`

#### Clasificación

**Application Service**

#### Responsabilidad

- Validar que los datos recolectados desde fuentes externas sean utilizables antes de construir `Daily`.
- Detectar problemas de integración, datos incompletos o fallos de resolución.

#### Validaciones mínimas

- Cada `TimeEntry` tiene una tarea resuelta en `resolvedTasks`.
- No existen worklogs huérfanos (sin `issue.id` o sin tarea asociada).
- `activeTasks` y `blockedTasks` tienen `id`, `key`, `title` y `status`.
- Las `Meeting` tienen `id` y `title`.

#### Contrato conceptual

```text
CollectedActivityValidator {
  validate(collected: CollectedActivity, config: AgentConfig): CollectedActivity | ValidationError
}
```

---

### `DailyBuilder`

#### Clasificación

**Domain Service**

#### Responsabilidad

- Recibir `CollectedActivity` y `AgentConfig`.
- Aplicar reglas de negocio para transformar datos recolectados en `Daily`.
- Construir `workDone`, `planned` y `blockers`.

#### Contrato conceptual

```text
DailyBuilder {
  build(collected: CollectedActivity, config: AgentConfig): Daily
}
```

#### Reglas que aplica

- R001: determinar trabajo realizado a partir de worklogs.
- R002: deduplicar tareas.
- R003: ordenar tareas por inicio del primer worklog.
- R004: mantener `KEY` y título.
- R005: incluir tareas activas en `planned`.
- R006: incluir reuniones del día en `planned`.
- R007: excluir reuniones configuradas.
- R008: incluir tareas bloqueantes.

---

### `DailyValidator`

#### Clasificación

**Domain Service**

#### Responsabilidad

- Validar que `Daily` cumple invariantes y reglas de `DAILY_RULES.md`.
- Detectar datos inválidos, duplicados o inconsistentes en el agregado.
- Permitir o rechazar el paso al `OutputFormatter`.

#### Validaciones mínimas

- Cada `Task` tiene `id`, `key`, `title` y `status`.
- No hay tareas duplicadas dentro de `workDone`, `planned` o `blockers`.
- `workDone` no contiene tareas en estados finales según `AgentConfig`.
- `blockers` contiene tareas con `status` en `AgentConfig.jira.blockerStatuses`.
- `planned` no contiene reuniones excluidas.
- `workDone` no contiene reuniones.
- `planned` solo contiene `PlannedItem` válidos.
- `Daily.date` es posterior o igual a `Daily.previousBusinessDay`.

#### Contrato conceptual

```text
DailyValidator {
  validate(daily: Daily, config: AgentConfig): ValidationResult
}

ValidationResult = ValidDaily | ValidationError
```

---

### `OutputFormatter`

#### Clasificación

**Presentation Service**

#### Responsabilidad

- Recibir `Daily` válida.
- Generar una representación textual para el consumidor.
- No accede a infraestructura ni a APIs externas.

#### Contrato conceptual

```text
OutputFormatter {
  format(daily: Daily): string
}
```

#### Formatos futuros

En el futuro podrían existir múltiples implementaciones:

- `DailyFormatter`: formato de Daily con asteriscos y guiones.
- `MarkdownFormatter`: lista en Markdown.
- `JsonFormatter`: salida estructurada JSON.
- `SlackFormatter`: mensaje para Slack.

---

## 8. Interfaces de clientes externos

### `CalendarClient`

#### Clasificación

**Infrastructure Client**

#### Responsabilidad

- Consultar Google Calendar para una fecha dada.
- Devolver reuniones sin procesar.

#### Contrato conceptual

```text
CalendarClient {
  getMeetings(date: Date): Promise<Meeting[]>
}
```

---

### `JiraClient`

#### Clasificación

**Infrastructure Client**

#### Responsabilidad

- Obtener tareas activas y bloqueantes según la configuración.
- Resolver identificadores de issues a objetos `Task`.

#### Contrato conceptual

```text
JiraClient {
  getActiveTasks(config: AgentConfig): Promise<Task[]>
  getBlockedTasks(config: AgentConfig): Promise<Task[]>
  resolveIssueIds(ids: string[], config: AgentConfig): Promise<Map<string, Task>>
}
```

#### Nota

La implementación concreta puede delegar en el MCP de Atlassian o en una API REST propia. El contrato no expone detalles de transporte.

---

### `TempoClient`

#### Clasificación

**Infrastructure Client**

#### Responsabilidad

- Consultar worklogs de Tempo para una fecha dada.
- Devolver `TimeEntry[]` sin resolver el issue asociado.

#### Contrato conceptual

```text
TempoClient {
  getWorklogs(date: Date, config: AgentConfig): Promise<TimeEntry[]>
}
```

---

## 9. Arquitectura en capas

```text
Presentation Layer
  ├── Entrypoint
  └── OutputFormatter

Application Layer
  ├── Engine
  ├── ActivityCollector
  ├── DailyRequest
  ├── CollectedActivity
  ├── CollectedActivityValidator
  └── AgentConfig

Domain Layer
  ├── Daily
  ├── Task
  ├── Meeting
  ├── TimeEntry
  ├── PlannedItem
  ├── DailyBuilder
  └── DailyValidator

Infrastructure Layer
  ├── CalendarClient
  ├── JiraClient
  ├── TempoClient
  ├── GoogleAuthProvider
  └── TempoAuthProvider
```

### Presentación

- `Entrypoint`: recibe comandos y devuelve el resultado al usuario.
- `OutputFormatter`: convierte `Daily` en representación textual.

### Aplicación

- `Engine`: orquesta el flujo.
- `ActivityCollector`: coordina clients y produce `CollectedActivity`.
- `DailyRequest`: comando de entrada.
- `CollectedActivity`: DTO de transporte.
- `CollectedActivityValidator`: valida datos externos.
- `AgentConfig`: configuración cargada desde YAML.

### Dominio

- `Daily`, `Task`, `Meeting`, `TimeEntry`, `PlannedItem`: modelos puros.
- `DailyBuilder`: aplica reglas de negocio.
- `DailyValidator`: garantiza invariantes del agregado.

### Infraestructura

- `CalendarClient`, `JiraClient`, `TempoClient`: adaptadores externos.
- `GoogleAuthProvider`, `TempoAuthProvider`: autenticación.

---

## 10. Flujo general

```text
Usuario
  │ "Generame la daily de hoy"
  ▼
Entrypoint
  │ determina targetDate = hoy
  ▼
Engine
  │ crea DailyRequest { targetDate, worklogDate }
  │ carga AgentConfig
  ▼
ActivityCollector
  ├─► CalendarClient.getMeetings(targetDate)            → Meeting[]
  ├─► JiraClient.getActiveTasks(config)                 → Task[]
  ├─► JiraClient.getBlockedTasks(config)                → Task[]
  └─► TempoClient.getWorklogs(worklogDate, config)      → TimeEntry[]
  │
  │ (resuelve issue.id -> Task vía JiraClient)
  │
  ▼
CollectedActivity
  │
  ▼
CollectedActivityValidator
  │
  ▼
DailyBuilder
  │ aplica reglas de negocio
  ▼
Daily
  │
  ▼
DailyValidator
  │ valida invariantes
  ▼
Daily válida
  │
  ▼
OutputFormatter
  │
  ▼
Engine
  ▼
Entrypoint
  ▼
Usuario
```

---

## 11. Principios DDD aplicados

- **Aggregate root**: `Daily` protege las invariantes del negocio.
- **Value objects**: `DailyRequest`, `PlannedItem`, `TaskStatus`, `Duration`.
- **Entities**: `Task`, `Meeting`, `TimeEntry`.
- **Ubiquitous language**: `workDone`, `planned`, `blockers`, `worklogDate` alineados con `DAILY_RULES.md`.
- **Anti-corruption layer**: los clients externos adaptan Google, Jira y Tempo al dominio.
- **Single responsibility**: cada componente hace una sola cosa (recolectar, validar datos externos, construir, validar dominio, formatear).
- **Capas separadas**: dominio aislado de infraestructura y presentación.

---

## 12. Resumen de contratos

| Concepto                     | Capa           | Propósito                                 |
| ---------------------------- | -------------- | ----------------------------------------- |
| `DailyRequest`               | Application    | Fechas de la solicitud.                   |
| `AgentConfig`                | Application    | Configuración cargada desde YAML.         |
| `CollectedActivity`          | Application    | Datos recolectados sin reglas de negocio. |
| `CollectedActivityValidator` | Application    | Validar datos externos.                   |
| `Task`                       | Domain         | Entidad de tarea con `status`.            |
| `Daily`                      | Domain         | Aggregate root del resultado.             |
| `PlannedItem`                | Domain         | Tarea o reunión planificada.              |
| `DailyBuilder`               | Domain         | Construir `Daily` aplicando reglas.       |
| `DailyValidator`             | Domain         | Garantizar invariantes.                   |
| `OutputFormatter`            | Presentation   | Generar representación textual.           |
| `CalendarClient`             | Infrastructure | Google Calendar.                          |
| `JiraClient`                 | Infrastructure | Jira Cloud.                               |
| `TempoClient`                | Infrastructure | Tempo.                                    |
