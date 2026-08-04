# Troubleshooting - Daily Activity Agent

## Problema 1: Worklogs vacíos en tempo.json

### Síntomas
- `tempo.json` tiene un array `worklogs` vacío
- No aparece información de "Trabajo realizado" en la Daily

### Causas posibles
1. API token de Tempo inválido o expirado
2. Account ID incorrecto
3. No hay worklogs registrados en Tempo para la fecha especificada
4. Problemas de conectividad con la API de Tempo

### Diagnóstico

#### Paso 1: Verificar variables de entorno
```bash
# Verifica que estas variables estén configuradas en .env
echo $TEMPO_API_TOKEN
echo $TEMPO_ACCOUNT_ID
```

#### Paso 2: Ejecutar script de prueba
```bash
npm run test:tempo
# O manualmente:
npx tsx scripts/test-tempo.ts
```

Este script:
- Valida que el token de API sea válido
- Verifica que el Account ID sea correcto
- Obtiene worklogs del día anterior
- Muestra información detallada de cada worklog

#### Paso 3: Verificar en Tempo directamente
1. Accede a https://app.tempo.io
2. Verifica que haya worklogs registrados en el día anterior
3. Confirma que el usuario autenticado sea el correcto

### Solución

#### Si el token es inválido:
1. Accede a https://app.tempo.io/settings/api-tokens
2. Genera un nuevo token de API
3. Actualiza `TEMPO_API_TOKEN` en `.env`

#### Si el Account ID es incorrecto:
1. Accede a https://app.tempo.io/settings/profile
2. Busca tu Account ID (formato: `XXXXXXXXXXXXXXXX`)
3. Actualiza `TEMPO_ACCOUNT_ID` en `.env`

#### Si no hay worklogs:
1. Verifica que hayas registrado tiempo en Jira el día anterior
2. Asegúrate de que los worklogs estén vinculados a issues de Jira
3. Verifica que la fecha sea correcta (último día hábil)

---

## Problema 2: Zona horaria incorrecta en calendar.json

### Síntomas
- Los horarios en `calendar.json` están en UTC en lugar de Argentina (UTC-3)
- Las reuniones muestran horarios incorrectos

### Solución

El script `fetch-calendar.ts` ahora obtiene automáticamente la zona horaria del calendario de Google Calendar.

#### Verificar zona horaria:
```bash
npx tsx scripts/test-calendar-debug.ts
```

Este script mostrará:
- La zona horaria configurada en tu calendario de Google
- Las reuniones de hoy con horarios en UTC y en la zona horaria local
- Los bounds del día en la zona horaria correcta

#### Si la zona horaria es incorrecta:
1. Accede a https://calendar.google.com/calendar/u/0/r/settings
2. Busca "Zona horaria"
3. Selecciona "America/Argentina/Buenos_Aires" (o tu zona horaria)
4. Guarda los cambios

---

## Problema 3: Información faltante en la Daily

### Síntomas
- La sección "¿En qué trabajaste en tu anterior día de trabajo?" está vacía
- Faltan reuniones en "¿En qué planeas trabajar hoy?"
- Faltan tareas activas

### Diagnóstico

#### Paso 1: Verificar worklogs
```bash
npx tsx scripts/test-tempo.ts
```

Si no hay worklogs, ver "Problema 1: Worklogs vacíos".

#### Paso 2: Verificar reuniones
```bash
npx tsx scripts/test-calendar-debug.ts
```

Si no hay reuniones:
- Verifica que haya eventos en tu calendario de Google para hoy
- Confirma que no estén marcados como "cancelados"

#### Paso 3: Verificar tareas activas en Jira
Ejecuta manualmente una búsqueda JQL en Jira:
```
assignee = currentUser() AND status IN ("En proceso", "In Progress")
```

Si no hay tareas:
- Verifica que tengas tareas asignadas
- Confirma que estén en estados activos

---

## Scripts de prueba disponibles

### test-tempo.ts
Valida la integración con Tempo API.

```bash
npx tsx scripts/test-tempo.ts
```

**Salida esperada:**
- Número total de worklogs encontrados
- Detalles de cada worklog (task ID, descripción, duración)

### test-calendar-debug.ts
Valida la integración con Google Calendar.

```bash
npx tsx scripts/test-calendar-debug.ts
```

**Salida esperada:**
- Zona horaria del calendario
- Número de reuniones encontradas
- Detalles de cada reunión (título, horarios en UTC y local)

### fetch-calendar.ts
Obtiene reuniones de Google Calendar y escribe en `.tmp/calendar.json`.

```bash
npx tsx scripts/fetch-calendar.ts 2026-08-03
```

### fetch-tempo.ts
Obtiene worklogs de Tempo y escribe en `.tmp/tempo.json`.

```bash
npx tsx scripts/fetch-tempo.ts 2026-08-03
```

---

## Verificación de credenciales

### Google Calendar
```bash
npm run verify:google
```

Verifica que:
- El token de refresco de Google sea válido
- Puedas acceder al calendario primario
- La zona horaria esté configurada correctamente

### Tempo
```bash
npx tsx scripts/test-tempo.ts
```

Verifica que:
- El token de API de Tempo sea válido
- El Account ID sea correcto
- Puedas obtener worklogs

### Jira (mediante MCP)
El Skill invocará automáticamente `mcp_call_tool` con `atlassian-mcp-server`.

Verifica que:
- Tengas acceso a la instancia de Atlassian
- El `cloudId` en `agent-config.yaml` sea correcto
- Tengas tareas asignadas

---

## Checklist de configuración

- [ ] `GOOGLE_CLIENT_ID` configurado en `.env`
- [ ] `GOOGLE_CLIENT_SECRET` configurado en `.env`
- [ ] `GOOGLE_REDIRECT_URI` configurado en `.env`
- [ ] `GOOGLE_REFRESH_TOKEN` configurado en `.env`
- [ ] `TEMPO_API_TOKEN` configurado en `.env`
- [ ] `TEMPO_ACCOUNT_ID` configurado en `.env`
- [ ] `ATLASSIAN_CLOUD_ID` configurado en `.env` (opcional, ya está en agent-config.yaml)
- [ ] Zona horaria de Google Calendar configurada a "America/Argentina/Buenos_Aires"
- [ ] `agent-config.yaml` tiene los estados activos y bloqueantes correctos
- [ ] `agent-config.yaml` tiene las reuniones excluidas correctas

---

## Logs y debugging

### Ver logs de fetch-calendar.ts
```bash
npx tsx scripts/fetch-calendar.ts 2026-08-03
```

Mostrará:
- Zona horaria detectada
- Número de reuniones encontradas
- Ruta del archivo generado

### Ver logs de fetch-tempo.ts
```bash
npx tsx scripts/fetch-tempo.ts 2026-08-03
```

Mostrará:
- Ruta del archivo generado

### Ver contenido de archivos temporales
```bash
cat .tmp/calendar.json | jq .
cat .tmp/tempo.json | jq .
```

---

## Contacto y soporte

Si los problemas persisten después de seguir estos pasos:

1. Verifica que todas las credenciales sean correctas
2. Ejecuta los scripts de prueba y guarda la salida
3. Revisa los logs de error en la consola
4. Consulta la documentación de las APIs:
   - [Tempo API Docs](https://apidocs.tempo.io/)
   - [Google Calendar API Docs](https://developers.google.com/calendar)
   - [Atlassian MCP Server](https://docs.devin.ai/cli/extensibility/mcp/overview)
