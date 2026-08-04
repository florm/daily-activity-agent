# Propuesta: Daily Activity Agent como Skill de Devin

## Resumen

Convertir el proyecto en un **Devin Skill** ubicado en `.devin/skills/daily/` que genere la Daily cuando el usuario solicite frases como:

- "Generame la daily de hoy"
- "Dame la daily"
- "Creame la daily"

**Devin es el runtime principal del agente.** El código TypeScript existente no es el entrypoint. Los únicos componentes TypeScript que se conservan son adaptadores para obtener datos de fuentes externas que no tienen MCP:

- `scripts/fetch-tempo.ts` → obtiene worklogs de Tempo y escribe `.tmp/tempo.json`.
- `scripts/fetch-calendar.ts` → obtiene reuniones de Google Calendar y escribe `.tmp/calendar.json`.

Jira se consulta directamente mediante MCP de Atlassian desde el runtime de Devin.

Las fuentes de verdad son:

- `docs/DAILY_RULES.md`
- `docs/execution-flow.md`
- `docs/domain-contracts.md`
- `.devin/skills/daily/agent-config.yaml`

---

## Correcciones aplicadas

### 1. DailyBuilder, DailyValidator y OutputFormatter

Estos componentes ya no son servicios ejecutados por Node. Sus responsabilidades pasan al Skill:

- **DailyBuilder** → instrucciones del `SKILL.md` que transforman los datos recolectados en la Daily final.
- **DailyValidator** → validaciones que el Skill ejecuta antes de responder.
- **OutputFormatter** → instrucciones estrictas de formato en el `SKILL.md`.

Los componentes TypeScript existentes (`DefaultDailyBuilder`, `DefaultDailyValidator`, `DefaultOutputFormatter`) se conservan como **referencia conceptual** dentro del repositorio, pero no forman parte del flujo principal del agente.

### 2. Scripts de Tempo y Google Calendar

Los scripts TypeScript no generan la Daily ni texto final. Su única responsabilidad es:

- Obtener datos de fuentes externas.
- Escribir JSON estructurado en `.tmp/`.

Ejemplo `fetch-tempo.ts`:

```json
{
  "worklogs": [
    {
      "issueId": "210226",
      "description": "Descripción",
      "startedAt": "2026-08-03T09:30:00",
      "durationSeconds": 7200
    }
  ]
}
```

Ejemplo `fetch-calendar.ts`:

```json
{
  "meetings": [
    {
      "title": "Nombre reunión",
      "start": "2026-08-04T10:00:00",
      "end": "2026-08-04T11:00:00"
    }
  ]
}
```

### 3. Intercambio entre scripts y Skill

Los scripts escriben sus resultados en archivos temporales dentro de `.tmp/`:

```text
.tmp/
  tempo.json
  calendar.json
```

Flujo concreto:

1. Devin ejecuta `fetch-tempo.ts`.
2. El script genera `.tmp/tempo.json`.
3. Devin lee `.tmp/tempo.json`.
4. Devin ejecuta `fetch-calendar.ts`.
5. El script genera `.tmp/calendar.json`.
6. Devin lee `.tmp/calendar.json`.
7. El Skill procesa la información.

### 4. Ubicación y activación del Skill

El Skill se ubica en:

```text
.devin/
 └── skills/
     └── daily/
         ├── SKILL.md
         └── agent-config.yaml
```

No se usa `/daily-activity` ni comandos obligatorios. El Skill se activa mediante lenguaje natural:

- "Generame la daily de hoy"
- "Dame la daily"
- "Creame la daily"

### 5. Ubicación de agent-config.yaml

El archivo de configuración se mueve al Skill:

```text
.devin/skills/daily/agent-config.yaml
```

El Skill lo lee al iniciar y lo utiliza para:

- construir las consultas Jira;
- filtrar reuniones excluidas;
- aplicar las reglas de generación.

### 6. Separación Skill Runtime vs código TypeScript

```text
Usuario
 |
 v
Devin Skill
 |
 +--> MCP Atlassian para Jira
 |
 +--> fetch-calendar.ts para Google Calendar
 |      escribe .tmp/calendar.json
 |
 +--> fetch-tempo.ts para Tempo
 |      escribe .tmp/tempo.json
 |
 +--> docs/DAILY_RULES.md
 |
 +--> docs/execution-flow.md
 |
 +--> docs/domain-contracts.md
 |
 v
Generación de la Daily
 |
 v
Respuesta final
```

- Devin interpreta la intención del usuario.
- Devin orquesta las herramientas.
- TypeScript solo funciona como adaptador para fuentes externas sin MCP.
- Node no es el entrypoint del agente.
- `Engine` no es el ejecutor principal.
- MCP no se consume desde código TypeScript.

---

## Arquitectura final

| Componente anterior           | Rol en el Skill                                                         |
| ----------------------------- | ----------------------------------------------------------------------- |
| `Entrypoint`                  | Lenguaje natural detectado por Devin.                                   |
| `Engine`                      | Cuerpo del `SKILL.md` que guía el flujo.                                |
| `ActivityCollector`           | Secuencia de `exec`, `mcp_call_tool` y lectura de `.tmp/*.json`.        |
| `DailyRequest`                | Variables internas del Skill: `targetDate` y `worklogDate`.             |
| `CalendarClient`              | `scripts/fetch-calendar.ts` escribe `.tmp/calendar.json`.               |
| `TempoClient`                 | `scripts/fetch-tempo.ts` escribe `.tmp/tempo.json`.                     |
| `JiraClient`                  | `mcp__atlassian-mcp-server__searchJiraIssuesUsingJql` y `getJiraIssue`. |
| `DailyBuilder`                | Lógica del prompt del Skill.                                            |
| `DailyValidator`              | Verificaciones del prompt del Skill.                                    |
| `OutputFormatter`             | Reglas finales de formato en el prompt.                                 |
| `Daily` / `CollectedActivity` | Datos transientes en el contexto del Skill.                             |

---

## Fuentes de verdad

- `docs/DAILY_RULES.md` — formato y reglas de negocio.
- `docs/execution-flow.md` — pasos del flujo.
- `docs/domain-contracts.md` — modelos del dominio.
- `.devin/skills/daily/agent-config.yaml` — estados activos, bloqueantes y reuniones excluidas.

---

## Archivos que se crean

- `.devin/skills/daily/SKILL.md`
- `.devin/skills/daily/agent-config.yaml`
- `.tmp/` (directorio temporal, no comiteado)

## Archivos que se conservan como referencia

- `docs/DAILY_RULES.md`
- `docs/execution-flow.md`
- `docs/domain-contracts.md`
- `src/infrastructure/calendar/googleCalendarClient.ts`
- `src/infrastructure/tempo/httpTempoClient.ts`
- `src/domain/services/defaultDailyBuilder.ts`
- `src/domain/services/defaultDailyValidator.ts`
- `src/presentation/defaultOutputFormatter.ts`

## Archivos que se eliminan en la migración final

- `src/infrastructure/jira/atlassianMcpJiraClient.ts`
- `src/infrastructure/mcp/mcpExecutor.ts`
- `src/infrastructure/jira/jiraClient.ts` (si no se usa)
- `src/infrastructure/auth/jiraAuthProvider.ts` (ya eliminado)
- `scripts/run-daily.ts`, `scripts/test-calendar.ts`, etc.

---

## Nota sobre componentes TypeScript

Los archivos `DefaultDailyBuilder`, `DefaultDailyValidator` y `DefaultOutputFormatter` quedan como **documentación viva** de las reglas. No se ejecutan. El Skill debe replicar su lógica siguiendo exactamente:

- `DAILY_RULES.md` para el formato y las reglas.
- `domain-contracts.md` para el modelo.
- `execution-flow.md` para el orden de pasos.

---

## Referencias

- [Devin Docs - Skills Overview](https://docs.devin.ai/cli/extensibility/skills/overview)
- [Devin Docs - Creating Skills](https://docs.devin.ai/cli/extensibility/skills/creating-skills)
- [Devin Docs - MCP Overview](https://docs.devin.ai/cli/extensibility/mcp/overview)
