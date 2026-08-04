# Análisis de autenticación para Jira Cloud

## Contexto del proyecto

- Aplicación local y personal.
- Ejecutada únicamente por el propietario.
- Solo lectura de información de Jira Cloud.
- Acceso al sitio de Jira con un email corporativo.
- No se distribuirá a otros usuarios ni se publicará como add-on.

## Alternativas analizadas

### 1. OAuth 2.0 (3LO) de Atlassian

**Cómo funciona**

1. Se registra una aplicación OAuth en [developer.atlassian.com](https://developer.atlassian.com/).
2. La app redirige al usuario a la página de autorización de Atlassian.
3. El usuario concede permisos y Atlassian devuelve un `authorization code`.
4. La app intercambia el code por un `access_token` y un `refresh_token`.
5. Las llamadas a la API deben hacerse a `https://api.atlassian.com/ex/jira/{cloudId}/...`, por lo que previamente hay que consultar `/oauth/token/accessible-resources` para obtener el `cloudId` del sitio.

**Ventajas**

- Método recomendado oficialmente por Atlassian.
- Tokens de acceso de corta duración.
- Scope granular: `read:jira-work`, `read:jira-user`, etc.
- Permite revocar el acceso desde la cuenta de Atlassian.
- Más adecuado si la app crece o se comparte con otros usuarios.

**Desventajas**

- Requiere registrar una app OAuth, incluso para uso personal.
- Necesita implementar flujo de autorización, manejo de refresh tokens y expiración.
- Las peticiones se redirigen a `api.atlassian.com` con `cloudId`, lo que añade complejidad.
- Si la organización corporativa bloquea OAuth apps o exige aprobación de admin, puede no funcionar.
- Más lento de implementar para un MVP personal.

**Complejidad de implementación**

Alta. Requiere:

- Registro de OAuth app.
- Servidor local para capturar el callback (como en Google Calendar).
- Almacenamiento seguro de tokens.
- Llamada previa a `accessible-resources`.
- Reconstrucción de las URLs base con `cloudId`.

**¿Requiere intervención del administrador?**

Posiblemente sí. Si el dominio corporativo de Jira restringe apps OAuth externas, el administrador debe aprobar la app.

**¿Sirve para una aplicación local ejecutada únicamente por mí?**

Sí, funciona, pero introduce una sobrecarga innecesaria para un uso individual de solo lectura.

---

### 2. Basic Auth con API token

**Cómo funciona**

1. El usuario genera un API token desde [id.atlassian.com](https://id.atlassian.com/manage-profile/security/api-tokens).
2. Se envía en cada petición REST la cabecera:
   `Authorization: Basic base64(email:apiToken)`.
3. Las llamadas se hacen directamente a `https://{dominio}.atlassian.net/rest/api/3/...`.

**Ventajas**

- Extremadamente sencillo de implementar.
- No requiere registrar app ni flujo de autorización.
- No requiere refresh tokens.
- Funciona directamente contra la URL del sitio, sin `cloudId`.
- El token puede revocarse o rotarse fácilmente desde la cuenta de Atlassian.
- Compatible con 2FA/SAML (Atlassian recomienda API tokens para reemplazar la contraseña).

**Desventajas**

- El token es de larga duración; si se filtra, puede usarse hasta revocarlo.
- No tiene scope granular; hereda los permisos del usuario.
- No es tan seguro como OAuth 2.0 (3LO).
- Atlassian lo considera recomendado solo para scripts y bots, no para apps en producción compartidas.

**Complejidad de implementación**

Baja. Se necesita solo:

- Crear el API token.
- Leer `JIRA_EMAIL` y `JIRA_API_TOKEN` desde variables de entorno.
- Construir la cabecera `Authorization: Basic ...`.

**¿Requiere intervención del administrador?**

Generalmente no, porque el token se vincula a la cuenta del usuario y no a una app. No requiere consentimiento de terceros.

**¿Sirve para una aplicación local ejecutada únicamente por mí?**

Sí, es el mecanismo más directo y práctico para este caso.

---

### 3. Atlassian Connect / JWT

**Cómo funciona**

Se crea una app en Atlassian Connect que se instala en el sitio de Jira. El intercambio de un contexto de seguridad genera JWTs para cada llamada.

**Ventajas**

- Muy seguro.
- Integrado en la plataforma.
- Bueno para add-ons distribuidos.

**Desventajas**

- Requiere crear, alojar y registrar un add-on.
- No tiene sentido para una app local y personal.

**Complejidad de implementación**

Muy alta para este contexto.

**¿Requiere intervención del administrador?**

Sí, requiere instalar el add-on en el sitio.

**¿Sirve para una aplicación local ejecutada únicamente por mí?**

No. Es excesivo.

---

### 4. Cookie-based / session auth

**Cómo funciona**

Reutiliza la sesión del navegador. No es viable para un cliente programático.

**Ventajas**

- No requiere tokens adicionales.

**Desventajas**

- No es para APIs externas.
- Requiere navegador.
- Muy frágil.

**Complejidad de implementación**

Impracticable para un agente TypeScript.

**¿Requiere intervención del administrador?**

No aplicable.

**¿Sirve para una aplicación local ejecutada únicamente por mí?**

No.

---

## Recomendación

### API token con Basic Auth

Para este proyecto, **la mejor estrategia es Basic Auth con API token**.

### Justificación

1. **Alineado con el caso de uso**: es una aplicación local, personal y de solo lectura. No se comparte, no se publica ni requiere impersonación de usuario.
2. **Simplicidad**: permite conectar con Jira en minutos, sin registrar apps OAuth ni implementar flujos de autorización.
3. **No depende del administrador**: no requiere aprobación corporativa de OAuth apps, que suele ser un punto de fricción en entornos con políticas estrictas.
4. **Suficiente para el MVP y la arquitectura actual**: el dominio no depende de Jira; el `JiraClient` solo necesitará `email`, `apiToken` y `baseUrl` para construir la cabecera y las URLs.
5. **Evolución controlada**: si en el futuro el agente se transforma en una app multiusuario, con servidor o compartida, se puede migrar a OAuth 2.0 (3LO) sin tocar el dominio, solo el adaptador de infraestructura.

### Variables de entorno necesarias

```text
JIRA_BASE_URL=https://{dominio}.atlassian.net
JIRA_EMAIL=usuario@empresa.com
JIRA_API_TOKEN=token-generado-en-atlassian
```

### Notas de seguridad

- El API token se almacena en `.env` y nunca se versiona.
- Se recomienda rotar el token periódicamente.
- El token hereda los permisos del usuario en Jira Cloud, por lo que el agente solo podrá ver lo que el usuario pueda ver en la interfaz web.
