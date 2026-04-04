import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as elasticache from "aws-cdk-lib/aws-elasticache";
import * as rds from "aws-cdk-lib/aws-rds";
import type * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import type { EnvironmentConfig } from "../config/environments.js";

export interface DatabaseStackProps extends cdk.StackProps {
  readonly config: EnvironmentConfig;
  readonly vpc: ec2.IVpc;
  readonly dbSecurityGroup: ec2.ISecurityGroup;
  readonly redisSecurityGroup: ec2.ISecurityGroup;
  readonly dbSecret: secretsmanager.ISecret;
}

/**
 * RDS PostgreSQL 16 and ElastiCache Redis 7.
 * Encryption at rest (KMS), TLS in transit, automated backups.
 * Maintenance window: Sunday 02:00–04:00 ET (see config).
 */
export class DatabaseStack extends cdk.Stack {
  public readonly dbInstance: rds.IDatabaseInstance;
  public readonly dbEndpoint: string;
  public readonly redisEndpoint: string;

  constructor(scope: Construct, id: string, props: DatabaseStackProps) {
    super(scope, id, props);

    const isolatedSubnets = props.vpc.selectSubnets({
      subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
    });

    // --- RDS PostgreSQL 16 ---
    const db = new rds.DatabaseInstance(this, "Postgres", {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: new ec2.InstanceType(props.config.dbInstanceClass),
      vpc: props.vpc,
      vpcSubnets: isolatedSubnets,
      securityGroups: [props.dbSecurityGroup],
      credentials: rds.Credentials.fromSecret(props.dbSecret),
      databaseName: "careprep",
      multiAz: props.config.dbMultiAz,
      storageEncrypted: true,
      backupRetention: cdk.Duration.days(props.config.dbBackupRetentionDays),
      preferredMaintenanceWindow: props.config.maintenanceWindow,
      deletionProtection: props.config.dbDeletionProtection,
      removalPolicy:
        props.config.name === "production" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    this.dbInstance = db;
    this.dbEndpoint = db.instanceEndpoint.hostname;

    // --- ElastiCache Redis 7 ---
    const redisSubnetGroup = new elasticache.CfnSubnetGroup(this, "RedisSubnets", {
      description: "CarePrep Redis subnet group",
      subnetIds: isolatedSubnets.subnetIds,
    });

    const redis = new elasticache.CfnReplicationGroup(this, "Redis", {
      replicationGroupDescription: `CarePrep ${props.config.name} Redis`,
      engine: "redis",
      engineVersion: "7.1",
      cacheNodeType: props.config.redisNodeType,
      numCacheClusters: 1 + props.config.redisReplicaCount,
      automaticFailoverEnabled: props.config.redisReplicaCount > 0,
      multiAzEnabled: props.config.redisReplicaCount > 0,
      cacheSubnetGroupName: redisSubnetGroup.ref,
      securityGroupIds: [props.redisSecurityGroup.securityGroupId],
      transitEncryptionEnabled: true,
      atRestEncryptionEnabled: true,
      preferredMaintenanceWindow: props.config.maintenanceWindow,
      snapshotRetentionLimit: props.config.dbBackupRetentionDays,
    });

    this.redisEndpoint = redis.attrPrimaryEndPointAddress;
  }
}
