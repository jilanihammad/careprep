/**
 * Environment-specific configuration for CarePrep infrastructure.
 *
 * Maintenance window: Sunday 02:00–04:00 ET (UTC-5 / UTC-4 DST)
 * All secrets stored in AWS Secrets Manager — never in env files or code.
 * TLS 1.2+ enforced everywhere; KMS encryption at rest for all data stores.
 */

export interface EnvironmentConfig {
  readonly name: string;
  readonly account: string;
  readonly region: string;

  // RDS
  readonly dbInstanceClass: string;
  readonly dbMultiAz: boolean;
  readonly dbBackupRetentionDays: number;
  readonly dbDeletionProtection: boolean;

  // ElastiCache Redis
  readonly redisNodeType: string;
  readonly redisReplicaCount: number;

  // ECS
  readonly ecsDesiredCount: number;
  readonly ecsCpu: number;
  readonly ecsMemory: number;

  // General
  readonly maintenanceWindow: string;
  readonly domainName: string;
}

/** Placeholder — replace with real AWS account IDs before first deploy. */
const ACCOUNT_PLACEHOLDER = "123456789012";
const REGION = "us-east-1";

export const environments: Record<string, EnvironmentConfig> = {
  dev: {
    name: "dev",
    account: ACCOUNT_PLACEHOLDER,
    region: REGION,

    dbInstanceClass: "db.t4g.micro",
    dbMultiAz: false,
    dbBackupRetentionDays: 7,
    dbDeletionProtection: false,

    redisNodeType: "cache.t4g.micro",
    redisReplicaCount: 0,

    ecsDesiredCount: 1,
    ecsCpu: 256,
    ecsMemory: 512,

    maintenanceWindow: "sun:07:00-sun:09:00", // UTC ≈ Sun 02:00–04:00 ET
    domainName: "dev.careprep.app",
  },

  staging: {
    name: "staging",
    account: ACCOUNT_PLACEHOLDER,
    region: REGION,

    dbInstanceClass: "db.t4g.small",
    dbMultiAz: false,
    dbBackupRetentionDays: 14,
    dbDeletionProtection: true,

    redisNodeType: "cache.t4g.small",
    redisReplicaCount: 0,

    ecsDesiredCount: 1,
    ecsCpu: 512,
    ecsMemory: 1024,

    maintenanceWindow: "sun:07:00-sun:09:00",
    domainName: "staging.careprep.app",
  },

  production: {
    name: "production",
    account: ACCOUNT_PLACEHOLDER,
    region: REGION,

    dbInstanceClass: "db.r7g.large",
    dbMultiAz: true,
    dbBackupRetentionDays: 35,
    dbDeletionProtection: true,

    redisNodeType: "cache.r7g.large",
    redisReplicaCount: 1,

    ecsDesiredCount: 2,
    ecsCpu: 1024,
    ecsMemory: 2048,

    maintenanceWindow: "sun:07:00-sun:09:00",
    domainName: "careprep.app",
  },
};
