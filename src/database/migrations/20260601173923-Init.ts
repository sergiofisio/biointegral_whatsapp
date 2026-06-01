import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init20260601173923 implements MigrationInterface {
  name = 'Init20260601173923';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      createEnumIfMissing('LeadStatus', [
        'NEW',
        'QUALIFYING',
        'QUALIFIED',
        'WAITING_HUMAN',
        'SCHEDULE_INTEREST',
        'SCHEDULED',
        'LOST',
        'BLOCKED',
      ]),
    );
    await queryRunner.query(
      createEnumIfMissing('MessageRole', ['CLIENT', 'ASSISTANT', 'HUMAN', 'SYSTEM']),
    );
    await queryRunner.query(createEnumIfMissing('MessageDirection', ['INBOUND', 'OUTBOUND']));
    await queryRunner.query(
      createEnumIfMissing('MessageIntent', [
        'GREETING',
        'PRICE',
        'SCHEDULE',
        'RESCHEDULE',
        'CANCEL',
        'SERVICE_INFO',
        'MICROPHYSIOTHERAPY',
        'BIODECODAGE',
        'PSYCHK',
        'BIORRESONANCE',
        'ANXIETY',
        'DEPRESSION',
        'PAIN',
        'OVERWEIGHT',
        'EMOTIONAL_SUPPORT',
        'LOCATION',
        'ONLINE_OR_PRESENTIAL',
        'HUMAN_REQUEST',
        'COMPLAINT',
        'EMERGENCY',
        'UNKNOWN',
      ]),
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "Lead" (
        "id" TEXT NOT NULL,
        "name" TEXT,
        "phone" TEXT NOT NULL,
        "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
        "intent" "MessageIntent",
        "serviceInterest" TEXT,
        "painPoint" TEXT,
        "preferredModality" TEXT,
        "source" TEXT NOT NULL DEFAULT 'whatsapp',
        "automationEnabled" BOOLEAN NOT NULL DEFAULT true,
        "needsHuman" BOOLEAN NOT NULL DEFAULT false,
        "lastMessageAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ConversationMessage" (
        "id" TEXT NOT NULL,
        "leadId" TEXT NOT NULL,
        "externalMessageId" TEXT,
        "role" "MessageRole" NOT NULL,
        "content" TEXT NOT NULL,
        "direction" "MessageDirection" NOT NULL,
        "intent" "MessageIntent",
        "metadata" JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ConversationMessage_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "Service" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "shortDescription" TEXT NOT NULL,
        "active" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "HumanHandoff" (
        "id" TEXT NOT NULL,
        "leadId" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "resolved" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "resolvedAt" TIMESTAMP(3),
        CONSTRAINT "HumanHandoff_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "AutomationLog" (
        "id" TEXT NOT NULL,
        "leadId" TEXT NOT NULL,
        "event" TEXT NOT NULL,
        "payload" JSONB,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AutomationLog_pkey" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `ALTER TABLE IF EXISTS "Lead" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "Service" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "Lead_phone_key" ON "Lead"("phone")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "ConversationMessage_externalMessageId_key" ON "ConversationMessage"("externalMessageId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "ConversationMessage_leadId_createdAt_idx" ON "ConversationMessage"("leadId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "Service_name_key" ON "Service"("name")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "HumanHandoff_leadId_resolved_idx" ON "HumanHandoff"("leadId", "resolved")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "AutomationLog_leadId_createdAt_idx" ON "AutomationLog"("leadId", "createdAt")`,
    );

    await queryRunner.query(
      addForeignKeyIfMissing(
        'ConversationMessage_leadId_fkey',
        `"ConversationMessage"`,
        `FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
      ),
    );
    await queryRunner.query(
      addForeignKeyIfMissing(
        'HumanHandoff_leadId_fkey',
        `"HumanHandoff"`,
        `FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
      ),
    );
    await queryRunner.query(
      addForeignKeyIfMissing(
        'AutomationLog_leadId_fkey',
        `"AutomationLog"`,
        `FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
      ),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "AutomationLog" DROP CONSTRAINT IF EXISTS "AutomationLog_leadId_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "HumanHandoff" DROP CONSTRAINT IF EXISTS "HumanHandoff_leadId_fkey"`,
    );
    await queryRunner.query(
      `ALTER TABLE IF EXISTS "ConversationMessage" DROP CONSTRAINT IF EXISTS "ConversationMessage_leadId_fkey"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "AutomationLog_leadId_createdAt_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "HumanHandoff_leadId_resolved_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "Service_name_key"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "ConversationMessage_leadId_createdAt_idx"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "ConversationMessage_externalMessageId_key"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "Lead_phone_key"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "AutomationLog"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "HumanHandoff"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Service"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ConversationMessage"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "Lead"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "MessageIntent"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "MessageDirection"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "MessageRole"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "LeadStatus"`);
  }
}

function createEnumIfMissing(name: string, values: string[]) {
  const enumValues = values.map((value) => `'${value}'`).join(', ');

  return `
    DO $$
    BEGIN
      CREATE TYPE "${name}" AS ENUM (${enumValues});
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END
    $$;
  `;
}

function addForeignKeyIfMissing(name: string, table: string, definition: string) {
  return `
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = '${name}'
      ) THEN
        ALTER TABLE ${table} ADD CONSTRAINT "${name}" ${definition};
      END IF;
    END
    $$;
  `;
}
