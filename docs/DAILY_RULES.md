# DAILY_RULES.md

# Daily Generator Agent - Reglas de Negocio

## Objetivo

El objetivo del Daily Generator Agent es generar automáticamente la Daily de trabajo del usuario utilizando información proveniente de las distintas fuentes de datos disponibles.

El agente debe producir un resultado consistente, repetible y confiable, respetando estrictamente las reglas definidas en este documento.

Este documento representa la especificación funcional del agente y tiene prioridad sobre cualquier decisión técnica o de implementación.

---

# Alcance

El agente tiene un único propósito:

> Generar la Daily correspondiente al día solicitado.

No es un agente conversacional general.

No debe responder preguntas fuera del dominio de la generación de la Daily.

---

# Comandos soportados

Los siguientes comandos deben interpretarse exactamente de la misma manera:

- Generame la daily de hoy
- Dame la daily de hoy
- Haceme la daily de hoy
- Creame la daily de hoy

En todos los casos el resultado esperado es exactamente el mismo.

---

# Formato de salida

La respuesta SIEMPRE debe respetar exactamente la siguiente estructura.

```
*¿En qué trabajaste en tu anterior día de trabajo?*
...

*¿En qué planeas trabajar hoy?*
...

*¿Tienes algún bloqueo?*
...
```

Reglas:

- Mantener exactamente los títulos.
- Mantener los caracteres `*`.
- Mantener el formato con listas utilizando `-`.
- Si el cliente de chat interpreta markdown, escapar `*` y `-` con `\` para que los caracteres sean visibles.
- Dejar una línea en blanco entre el título de sección y el primer ítem.
- Cada ítem debe estar en su propia línea; si se escapan los guiones, agregar dos espacios al final de cada línea de ítem para forzar el salto de línea.
- No agregar espacios adicionales entre los ítems, salvo los dos espacios del salto de línea.
- No agregar encabezados.
- No agregar introducciones.
- No agregar explicaciones.
- No agregar conclusiones.
- No agregar emojis.
- No cambiar el orden de las secciones.

---

# Definiciones

## Último día hábil

Corresponde al último día laborable anterior a la fecha solicitada.

Ejemplos:

| Fecha solicitada | Último día hábil |
| ---------------- | ---------------- |
| Martes           | Lunes            |
| Miércoles        | Martes           |
| Jueves           | Miércoles        |
| Viernes          | Jueves           |
| Lunes            | Viernes          |

En esta primera versión no se consideran feriados.

---

## Trabajo realizado

Se considera trabajo realizado toda tarea que posea al menos un registro de horas (worklog) correspondiente al último día hábil.

---

## Trabajo planificado

Se considera trabajo planificado toda tarea que se encuentre actualmente en estado activo.

---

## Bloqueo

Se considera bloqueo toda tarea cuyo estado pertenezca al conjunto de estados configurados como bloqueantes.

Actualmente:

- Comentarios
- Comments

---

# Reglas de Negocio

## R001 - Trabajo realizado

Fuente de datos:

Tempo.

Proceso:

1. Determinar el último día hábil.
2. Obtener todos los worklogs registrados durante ese día.
3. Obtener la tarea asociada a cada worklog.

Resultado:

Una lista de tareas.

---

## R002 - Eliminar duplicados por sección

Una tarea puede tener múltiples worklogs.

Una tarea o reunión no debe aparecer repetida dentro de la misma sección de la Daily. Sin embargo, puede aparecer tanto en `trabajo realizado` como en `trabajo planificado` si fue trabajada ayer y sigue activa hoy.

---

## R003 - Orden del trabajo realizado

Las tareas deben mantenerse en el mismo orden en que fueron registradas durante la jornada.

No ordenar alfabéticamente.

No ordenar por prioridad.

---

## R004 - Información mostrada

Cada tarea debe mostrarse utilizando el siguiente formato:

```
- [KEY] Título de la tarea
```

Ejemplo:

```
- [INT0012-5109] Generar listado de servicios batch que ya están deprecados
```

No agregar tiempos.

No agregar estados.

No agregar proyectos.

No resumir el título.

---

## R005 - Trabajo planificado

Fuente de datos:

Jira.

Obtener todas las tareas activas asignadas al usuario.

Estados considerados activos:

- En proceso
- In Progress

Cada tarea debe aparecer utilizando el formato:

```
- [KEY] Título
```

---

## R006 - Reuniones del día

Fuente de datos:

Google Calendar.

Obtener todas las reuniones correspondientes al día solicitado.

Las reuniones válidas deben agregarse dentro de la sección:

```
¿En qué planeas trabajar hoy?
```

Formato:

```
- [SESIONES] Nombre de la reunión
```

---

## R007 - Exclusión de reuniones

Las siguientes reuniones nunca deben aparecer en la Daily.

Actualmente:

```
[MX26955-7][GETM] The best Team
```

La lista de reuniones excluidas debe ser configurable.

---

## R008 - Bloqueos

Fuente de datos:

Jira.

Buscar tareas cuyo estado pertenezca a los estados bloqueantes.

Actualmente:

- Comentarios
- Comments

Si existen tareas:

```
*¿Tienes algún bloqueo?*

- [KEY] Título
```

Si no existen tareas:

```
*¿Tienes algún bloqueo?*

No
```

---

## R009 - Worklogs de registro de horas asociados a sesiones

Si un worklog pertenece a la tarea de registro de horas (`MX27694-10`) y su descripción coincide con el título de una reunión del día hábil anterior, no se debe mostrar la tarea de Jira. En su lugar, se representa el trabajo realizado como sesión:

```
- [SESIONES] Nombre de la reunión
```

**Ejemplo:** un worklog con `issueId` `166049` y descripción que coincide con la reunión `Liberación GETM` se muestra como `- [SESIONES] Liberación GETM`.

---

# Reglas de Exclusión

El agente nunca debe:

- Inventar tareas.
- Inventar reuniones.
- Inventar bloqueos.
- Modificar el título de una tarea.
- Resumir una tarea.
- Traducir nombres.
- Completar información faltante utilizando IA.
- Mostrar tareas en estado Done.
- Mostrar tareas finalizadas.
- Mostrar tareas cerradas.
- Mostrar reuniones excluidas.

---

# Configuración

Los siguientes valores deben poder configurarse sin modificar la lógica del agente.

## Estados activos

```
En proceso
In Progress
```

---

## Estados bloqueantes

```
Comentarios
Comments
```

---

## Reuniones excluidas

```
[MX26955-7][GETM] The best Team
```

---

# Fuentes de información

| Información         | Fuente          |
| ------------------- | --------------- |
| Trabajo realizado   | Tempo           |
| Trabajo planificado | Jira            |
| Reuniones           | Google Calendar |
| Bloqueos            | Jira            |

---

# Casos Especiales

## Sin worklogs

Si no existen worklogs en el último día hábil:

```
*¿En qué trabajaste en tu anterior día de trabajo?*

Sin actividad registrada.
```

---

## Sin reuniones

Si no existen reuniones válidas:

No agregar reuniones.

---

## Sin tareas activas

Si no existen tareas activas:

La sección mostrará únicamente las reuniones del día.

---

## Sin bloqueos

Mostrar:

```
*¿Tienes algún bloqueo?*

No
```

---

# Principios del Agente

El agente debe priorizar siempre la exactitud de la información por sobre la generación de texto.

Ante cualquier duda o falta de información:

- Nunca inventar contenido.
- Nunca asumir trabajo realizado.
- Nunca inferir tareas.
- Nunca completar información faltante utilizando IA.

Es preferible devolver una Daily incompleta antes que una Daily incorrecta.

La confianza en la información tiene prioridad absoluta sobre la completitud del reporte.
