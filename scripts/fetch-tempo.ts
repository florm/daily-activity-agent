import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { HttpTempoClient } from '../src/infrastructure/tempo/httpTempoClient.js';
import { ApiTokenTempoAuthProvider } from '../src/infrastructure/auth/tempoAuthProvider.js';
import type { AgentConfig } from '../src/application/agentConfig.js';



interface TempoWorklog {
  issueId: string;
  description?: string;
  startedAt: string;
  durationSeconds: number;
}

interface TempoOutput {
  worklogs: TempoWorklog[];
}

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

function parseDate(dateString: string): Date {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date format: ${dateString}`);
  }
  return date;
}

async function main(): Promise<void> {
  try {
    // Obtener la fecha del argumento o usar hoy
    const dateArg = process.argv[2];
    const targetDate = dateArg ? parseDate(dateArg) : new Date();

    console.log(`Fetching worklogs for: ${targetDate.toISOString()}`);

    const { apiToken, accountId } = getTempoAuthConfig();
    const authProvider = new ApiTokenTempoAuthProvider(apiToken);
    const tempoClient = new HttpTempoClient(authProvider, accountId);

    // Crear una configuración mínima para pasar a getWorklogs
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

    const timeEntries = await tempoClient.getWorklogs(targetDate, config);
    console.log(`Found ${timeEntries.length} worklogs`);

    const output: TempoOutput = {
      worklogs: timeEntries.map((entry) => ({
        issueId: entry.taskId,
        description: entry.description,
        startedAt: entry.startedAt.toISOString(),
        durationSeconds: entry.duration.totalSeconds,
      })),
    };

    // Crear directorio .tmp si no existe
    const tmpDir = path.join(process.cwd(), '.tmp');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }

    // Escribir el archivo JSON
    const outputPath = path.join(tmpDir, 'tempo.json');
    const jsonContent = JSON.stringify(output, null, 2);
    fs.writeFileSync(outputPath, jsonContent);

    // Verificar que el archivo se escribió correctamente
    const written = fs.readFileSync(outputPath, 'utf-8');
    if (written !== jsonContent) {
      throw new Error('File verification failed: written content does not match');
    }

    console.log(`Tempo data written to ${outputPath}`);
    console.log(`File size: ${written.length} bytes`);
  } catch (error) {
    console.error('Error in fetch-tempo:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}

void main().catch((error) => {
  console.error('Error:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
