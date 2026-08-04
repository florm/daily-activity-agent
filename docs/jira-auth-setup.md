# Jira Cloud API Token Setup

This project uses Jira Cloud with **Basic Auth + API token**, which is the most practical method for a local, single-user application.

## 1. Generate an API token

1. Sign in to your Atlassian account at [id.atlassian.com](https://id.atlassian.com/manage-profile/security/api-tokens).
2. Go to **Security > Create and manage API tokens**.
3. Click **Create API token**.
4. Enter a label, e.g. `daily-activity-agent`.
5. Copy the token immediately. Atlassian will show it only once.

## 2. Find your Jira Cloud base URL

Your base URL is typically:

```text
https://your-domain.atlassian.net
```

Replace `your-domain` with the name of your Jira Cloud site.

## 3. Configure environment variables

1. Copy `.env.example` to `.env` if you haven't already:
   ```bash
   cp .env.example .env
   ```
2. Fill in the Jira variables:
   ```text
   JIRA_BASE_URL=https://your-domain.atlassian.net
   JIRA_EMAIL=your-email@example.com
   JIRA_API_TOKEN=token-copied-from-atlassian
   ```

## 4. Test the connection

Run the Jira test script:

```bash
npm run test:jira
```

It will print the `KEY`, `SUMMARY` and `STATUS` of tasks assigned to you and with status `En proceso` or `Comments`.

## 5. Security notes

- Keep the API token in `.env` and never commit it.
- The token has the same permissions as your Jira user.
- Rotate the token if you suspect it was exposed or compromised.
