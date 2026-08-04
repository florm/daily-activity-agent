# Implementación del Daily Activity Agent como Devin Skill

## Resumen de cambios

Se ha convertido exitosamente el Daily Activity Agent en un **Devin Skill** ubicado en `.devin/skills/daily/` que genera la Daily cuando el usuario solicita frases como:

- "Generame la daily de hoy"
- "Dame la daily"
- "Creame la daily"

## Archivos creados

### 1. Scripts de obtención de datos

#### `scripts/fetch-calendar.ts`
- Obtiene reuniones de Google Calendar para una fecha específica
- Escribe el resultado en `.tmp/calendar.json`
- Formato de salida:
  ```json
  {
    "meetings": [
      {
        "title": "Nombre reunión",
        "start": "2026-08-03T10:00:00Z",
        "end": "2026-08-03T11:00:00Z"
      }
    ]
  }
  ```

#### `scripts/fetch-tempo.ts`
- Obtiene worklogs de Tempo para una fecha específica
- Escribe el resultado en `.tmp/tempo.json`
- Formato de salida:
  ```json
  {
    "worklogs": [
      {
        "issueId": "210226",
        "description": "Descripción",
        "startedAt": "2026-08-03T09:30:00Z",
        "durationSeconds": 7200
      }
    ]
  }
  ```

### 2. Skill configuration

#### `.devin/skills/daily/SKILL.md`
- Define el flujo operativo completo del Skill
- Especifica exactamente qué datos obtener de cada fuente
- Detalla las reglas de negocio a aplicar
- Define el formato exacto de salida
- Incluye validaciones obligatorias
- Documenta casos especiales

#### `.devin/skills/daily/agent-config.yaml`
- Configuración centralizada del Skill
- Estados activos de Jira
- Estados bloqueantes de Jira
- Reuniones excluidas de Google Calendar
- Identificador de la instancia de Atlassian

### 3. Directorio temporal

#### `.tmp/`
- Directorio para archivos temporales generados por los scripts
- Agregado a `.gitignore` para no comitear datos transientes

## Archivos modificados

### `.gitignore`
- Agregada entrada `.tmp` para excluir archivos temporales

## Arquitectura

```
Usuario
 |
 v
Devin Skill (SKILL.md)
 |
 +--> MCP Atlassian para Jira
 |    - Tareas activas
 |    - Tareas bloqueantes
 |    - Resolución de issue.id
 |
 +--> fetch-calendar.ts para Google Calendar
 |    escribe .tmp/calendar.json
 |
 +--> fetch-tempo.ts para Tempo
 |    escribe .tmp/tempo.json
 |
 +--> Leer configuración de agent-config.yaml
 |
 v
Generación de la Daily
 |
 v
Respuesta final formateada
```

## Flujo de ejecución

1. **Detectar solicitud**: Usuario solicita "Generame la daily de hoy"
2. **Calcular fechas**: targetDate = hoy, worklogDate = último día hábil
3. **Leer configuración**: Cargar `agent-config.yaml`
4. **Obtener datos en paralelo**:
   - Ejecutar `fetch-calendar.ts` → `.tmp/calendar.json`
   - Ejecutar `fetch-tempo.ts` → `.tmp/tempo.json`
   - Consultar tareas activas de Jira
   - Consultar tareas bloqueantes de Jira
5. **Resolver worklogs**: Mapear issueId a Task (key + title)
6. **Aplicar reglas de negocio**:
   - Deduplicar tareas
   - Ordenar por startedAt
   - Filtrar reuniones excluidas
7. **Validar**: Verificar consistencia de datos
8. **Generar respuesta**: Formato exacto de la Daily

## Reglas de negocio

### Trabajo realizado
- Fuente: Tempo (worklogs del último día hábil)
- Deduplicado por issueId
- Ordenado por startedAt del primer worklog
- Formato: `- [KEY] Título`

### Trabajo planificado
- Fuente: Jira (tareas activas) + Google Calendar (reuniones)
- Excluir reuniones en `calendar.excludedMeetings`
- No duplicar con trabajo realizado
- Formato: `- [KEY] Título` para tareas, `- [SESIONES] Nombre` para reuniones

### Bloqueos
- Fuente: Jira (tareas en estados bloqueantes)
- Validar que status esté en `jira.blockerStatuses`
- Formato: `- [KEY] Título`

## Validaciones

Antes de generar la respuesta, se verifica:
- ✓ No hay tareas duplicadas
- ✓ No hay reuniones excluidas
- ✓ Cada bloqueo tiene status válido
- ✓ worklogDate ≤ targetDate
- ✓ Cada tarea tiene key y title
- ✓ Cada reunión tiene title, start y end

## Restricciones

El Skill nunca debe:
- Inventar tareas, reuniones o bloqueos
- Modificar títulos de Jira
- Agregar comentarios o explicaciones
- Cambiar el formato de salida
- Usar emojis
- Responder preguntas fuera del dominio

## Archivos de referencia (no modificados)

Los siguientes archivos se conservan como documentación viva y referencia:

- `docs/DAILY_RULES.md` - Reglas de negocio
- `docs/execution-flow.md` - Flujo de ejecución
- `docs/domain-contracts.md` - Contratos del dominio
- `src/infrastructure/calendar/googleCalendarClient.ts` - Implementación de Calendar
- `src/infrastructure/tempo/httpTempoClient.ts` - Implementación de Tempo
- `src/domain/services/defaultDailyBuilder.ts` - Referencia de DailyBuilder
- `src/domain/services/defaultDailyValidator.ts` - Referencia de DailyValidator
- `src/presentation/defaultOutputFormatter.ts` - Referencia de OutputFormatter

## Próximos pasos

1. Compilar el proyecto: `npm run build`
2. Probar el Skill invocando: "Generame la daily de hoy"
3. Verificar que los scripts fetch-calendar.ts y fetch-tempo.ts se ejecuten correctamente
4. Validar que la salida siga el formato exacto especificado

## Notas importantes

- El `Engine` es ahora el propio `SKILL.md`
- `DailyBuilder`, `DailyValidator` y `OutputFormatter` están representados por las instrucciones del Skill
- Los scripts TypeScript son únicamente adaptadores para fuentes sin MCP
- Jira se consulta directamente mediante `mcp_call_tool` con `atlassian-mcp-server`
- La configuración es completamente externalizada en `agent-config.yaml`
