# Revisión arquitectónica — Daily Activity Agent

## Alcance

Este informe compara la estructura de código actual del proyecto contra los documentos aprobados:

- `DAILY_RULES.md`
- `docs/execution-flow.md` (v2)
- `docs/domain-contracts.md`

No se modificó código. El objetivo es detectar desviaciones y proponer ajustes.

---

## 1. Separación de capas

### Cumple correctamente

| Capa | Ubicación | Estado |
| --- | --- | --- |
| Domain | `src/domain/entities/`, `src/domain/valueObjects/`, `src/domain/services/` | Cumple |
| Application | `src/application/` | Cumple |
| Infrastructure | `src/infrastructure/clients/`, `src/infrastructure/auth/` | Cumple |
| Presentation | `src/presentation/` | Cumple |

### Domain Layer

- No importa `googleapis`, `@atlassian`, `node-fetch`, `date-fns` ni ninguna librería externa.
- No conoce Google Calendar, Jira, Tempo ni HTTP.
- Contiene únicamente `Task`, `Meeting`, `TimeEntry`, `Daily`, `PlannedItem`, `Participant`, `Duration`, `TaskStatus`.
- Los services de dominio (`DailyBuilder`, `DailyValidator`) importan `AgentConfig` y `CollectedActivity` desde `src/application/`, lo cual está alineado con `domain-contracts.md`.

### Application Layer

- `DailyRequest`, `AgentConfig`, `CollectedActivity` viven aquí.
- `ActivityCollector`, `DailyEngine`, `CollectedActivityValidator` están correctamente colocados.
- No realiza transformaciones de negocio; solo define contratos y DTOs.

### Infrastructure Layer

- `GoogleCalendarClient` importa `googleapis`.
- `JiraClient` y `TempoClient` son interfaces.
- `GoogleAuthProvider` y `TempoAuthProvider` manejan autenticación.
- No hay lógica de negocio aquí.

### Presentation Layer

- `OutputFormatter` importa `Daily`.
- `Entrypoint` importa `DailyEngine`.
- Ambos se limitan a transformación de salida y recepción de comandos.

### Observación

`src/utils/date.ts` y `src/utils/logger.ts` están fuera de las cuatro capas. Esto no contradice la arquitectura, pero `date.ts` podría considerarse infraestructura dado que usa `date-fns-tz`.

---

## 2. Modelos de dominio

### Cumple correctamente

| Concepto | Ubicación | Estado |
| --- | --- | --- |
| `Daily` aggregate | `src/domain/entities/daily.ts` | Cumple |
| `Task` entity | `src/domain/entities/task.ts` | Cumple |
| `Meeting` entity | `src/domain/entities/meeting.ts` | Cumple |
| `TimeEntry` entity | `src/domain/entities/timeEntry.ts` | Cumple |
| `PlannedItem` union | `src/domain/valueObjects/plannedItem.ts` | Cumple |
| `DailyRequest` | `src/application/dailyRequest.ts` | Cumple |
| `CollectedActivity` | `src/application/collectedActivity.ts` | Cumple |

### Detalles

- `Daily` es el aggregate root con `workDone`, `planned` y `blockers`.
- `PlannedItem` es una unión discriminada entre `PlannedTask` y `PlannedMeeting`.
- `Task` tiene `status: string`, cumpliendo con `domain-contracts.md`.
- `TaskStatus` value object existe pero no está vinculado a `Task`; es un tipo opcional para el futuro.

### Observación menor

`TaskStatus` podría eliminarse si no se usa, o bien integrarse como tipo alternativo para `Task.status`. Hoy no genera errores de build pero tampoco aporta funcionalidad.

---

## 3. Responsabilidades

### Cumple correctamente

| Componente | Ubicación | Responsabilidad | Estado |
| --- | --- | --- | --- |
| `ActivityCollector` | `src/application/activityCollector.ts` | Recolectar datos; no construir `Daily`. | Cumple |
| `DailyBuilder` | `src/domain/services/dailyBuilder.ts` | Transformar `CollectedActivity` en `Daily`. | Cumple |
| `DailyValidator` | `src/domain/services/dailyValidator.ts` | Validar invariantes de `Daily`. | Cumple |
| `OutputFormatter` | `src/presentation/outputFormatter.ts` | Generar salida textual. | Cumple |
| `CollectedActivityValidator` | `src/application/collectedActivityValidator.ts` | Validar datos externos. | Cumple |

### Nota

Todos los componentes son `interface`, no implementaciones. Las implementaciones se agregarán en etapas posteriores.

---

## 4. Contratos

### Cumple correctamente

| Contrato | Archivo | Coincide con `domain-contracts.md` |
| --- | --- | --- |
| `CalendarClient` | `src/infrastructure/clients/calendar.ts` | Sí |
| `JiraClient` | `src/infrastructure/clients/jira.ts` | Sí |
| `TempoClient` | `src/infrastructure/clients/tempo.ts` | Sí |
| `DailyBuilder` | `src/domain/services/dailyBuilder.ts` | Sí |
| `DailyValidator` | `src/domain/services/dailyValidator.ts` | Sí |
| `OutputFormatter` | `src/presentation/outputFormatter.ts` | Sí |
| `ActivityCollector` | `src/application/activityCollector.ts` | Sí |
| `DailyEngine` | `src/application/engine.ts` | Sí (llamado `Engine` en docs) |
| `Entrypoint` | `src/presentation/entrypoint.ts` | Sí |

### Diferencias menores en nombres

- `domain-contracts.md` menciona `Engine`; el código lo llamó `DailyEngine`. La responsabilidad es idéntica.
- `domain-contracts.md` usa `blockerStatuses` en `AgentConfig`; el código usa `blockerStatuses`. Coincide.

---

## 5. Código existente previo

### Archivos que quedaron fuera de la arquitectura nueva

| Archivo | Problema | Recomendación |
| --- | --- | --- |
| `scripts/auth-google.ts` | Importa `../src/auth/googleAuthProvider.js` (ruta eliminada). | Actualizar import a `../src/infrastructure/auth/googleAuthProvider.js`. |
| `scripts/verify-google-auth.ts` | Importa `../src/auth/googleAuthProvider.js` (ruta eliminada). | Actualizar import a `../src/infrastructure/auth/googleAuthProvider.js`. |
| `scripts/test-calendar.ts` | Importa `../src/clients/calendar.js` (ruta eliminada). | Actualizar import a `../src/infrastructure/clients/googleCalendarClient.js` y `calendar.js`. |
| `scripts/test-jira.ts` | Usa `HttpJiraClient` (eliminado). Arquitectura ahora espera `JiraClient` con MCP. | Eliminar o reescribir cuando exista implementación de `JiraClient`. |
| `package.json` `main` y `types` | Apuntan a `dist/engine.js` y `dist/engine.d.ts`; `engine.ts` ahora está en `src/application/engine.ts`. | Actualizar a `dist/application/engine.js` y `dist/application/engine.d.ts` o crear `src/index.ts` como punto de entrada. |
| `package.json` script `dev` | Ejecuta `tsx watch src/engine.ts` (archivo eliminado). | Actualizar a un entrypoint concreto (`src/index.ts` o `src/presentation/cli.ts`). |
| `package.json` scripts `test:jira`, `test:calendar` | Apuntan a scripts con rutas y contratos obsoletos. | Revisar o deshabilitar hasta que existan tests reales. |

### Archivo `src/utils/date.ts`

- Usa `date-fns-tz`, una librería externa.
- No es parte del dominio ni de la aplicación; es infraestructura concreta.
- **Recomendación**: mover a `src/infrastructure/utils/date.ts` o `src/infrastructure/date/dateHelper.ts`.

### Archivo `src/utils/logger.ts`

- Es un placeholder.
- **Recomendación**: implementar en `src/infrastructure/logging/logger.ts` cuando se defina el logger definitivo, o eliminar si no se usa.

---

## 6. Diferencias encontradas

| Nº | Diferencia | Tipo | Gravedad |
| --- | --- | --- | --- |
| 1 | `DailyEngine` en lugar de `Engine` solo en nombre. | Nomenclatura | Baja |
| 2 | `TaskStatus` no se vincula a `Task`. | Modelo | Baja |
| 3 | `src/utils/date.ts` no está en infraestructura. | Ubicación | Media |
| 4 | `src/utils/logger.ts` es un placeholder suelto. | Ubicación | Baja |
| 5 | Scripts en `scripts/` apuntan a rutas antiguas. | Mantenimiento | Alta (affects runtime) |
| 6 | `package.json` apunta a `src/engine.ts` y `dist/engine.js`. | Configuración | Alta (breaks dev/main) |
| 7 | `JiraClient` no tiene implementación concreta. | Implementación | Esperado (aún no aprobada) |
| 8 | `TempoClient` no tiene implementación concreta. | Implementación | Esperado (aún no aprobada) |

---

## 7. Cambios recomendados

### Alta prioridad

1. **Actualizar `package.json`**:
   - `main` y `types` apunten a un entrypoint real (`dist/application/engine.js` o un futuro `dist/index.js`).
   - Corregir script `dev`.
   - Revisar scripts `test:calendar` y `test:jira`.

2. **Corregir imports de scripts en `scripts/`**:
   - `auth-google.ts` y `verify-google-auth.ts` a `../src/infrastructure/auth/googleAuthProvider.js`.
   - `test-calendar.ts` a `../src/infrastructure/clients/googleCalendarClient.js`.
   - `test-jira.ts` eliminar o adaptar al MCP de Atlassian cuando esté listo.

### Media prioridad

3. **Reubicar `src/utils/date.ts`**:
   - Mover a `src/infrastructure/utils/date.ts` porque depende de `date-fns-tz`.

4. **Decidir sobre `TaskStatus`**:
   - Integrarlo en `Task` como `status: TaskStatus | string` o eliminarlo si no se usa.

### Baja prioridad

5. **Eliminar o implementar `src/utils/logger.ts`**.

6. **Crear `src/index.ts` o un entrypoint CLI** cuando se implemente el motor.

---

## 8. Veredicto general

La estructura de código actual **cumple satisfactoriamente** con la arquitectura definida en `domain-contracts.md` y `execution-flow.md`.

Las capas están bien separadas, el dominio no conoce infraestructura, y los contratos coinciden con los modelos aprobados.

Los únicos problemas relevantes son de **configuración y scripts previos** (`package.json`, `scripts/`), no de arquitectura. Recomiendo corregirlos antes de continuar con la implementación del motor y los clients restantes.
