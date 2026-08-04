import 'dotenv/config';
import { ApiTokenTempoAuthProvider } from '../src/infrastructure/auth/tempoAuthProvider.js';
import { HttpTempoClient } from '../src/infrastructure/tempo/httpTempoClient.js';
import type { AgentConfig } from '../src/application/agentConfig.js';

function getTempoAuthConfig(): {
  apiToken: string;
  accountId: string;
} {
  const apiToken = process.env.TEMPO_API_TOKEN;
  const accountId = process.env.TEMPO_ACCOUNT_ID;

  if (!apiToken || !accountId) {
    throw new Error(
      'Missing required Tempo environment variables. ' +
      'Check TEMPO_API_TOKEN and TEMPO_ACCOUNT_ID.'
    );
  }

  return { apiToken, accountId };
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function main(): Promise<void> {
  const { apiToken, accountId } = getTempoAuthConfig();

  console.log('=== Tempo API Test ===\n');
  console.log(`API Token: ${apiToken.substring(0, 10)}...`);
  console.log(`Account ID: ${accountId}\n`);

  const authProvider = new ApiTokenTempoAuthProvider(apiToken);
  const tempoClient = new HttpTempoClient(authProvider, accountId);

  // Crear una configuración mínima
  const config: AgentConfig = {
    jira: {
      activeStatuses: [],
      blockerStatuses: [],
    },
    calendar: {
      excludedMeetings: [],
    },
    output: {
      format: 'daily',
    },
  };

  // Probar con la fecha de ayer
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  console.log(`Fetching worklogs for: ${formatDate(yesterday)}\n`);

  try {
    const timeEntries = await tempoClient.getWorklogs(yesterday, config);

    console.log(`Total worklogs found: ${timeEntries.length}\n`);

    if (timeEntries.length === 0) {
      console.log('⚠️  No worklogs found for this date.');
      console.log('Possible causes:');
      console.log('  1. No time entries were logged on this date');
      console.log('  2. API token is invalid or expired');
      console.log('  3. Account ID is incorrect');
      console.log('  4. User has no access to Tempo API');
      return;
    }

    console.log('Worklogs:');
    for (const entry of timeEntries) {
      console.log(`\n  Task ID: ${entry.taskId}`);
      console.log(`  Description: ${entry.description || '(no description)'}`);
      console.log(`  Started: ${entry.startedAt.toISOString()}`);
      console.log(`  Duration: ${entry.duration.totalSeconds} seconds (${(entry.duration.totalSeconds / 3600).toFixed(2)} hours)`);
    }
  } catch (error) {
    console.error('❌ Error fetching worklogs:');
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

void main().catch(console.error);
