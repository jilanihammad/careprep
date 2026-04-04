import * as cdk from "aws-cdk-lib";
import * as kms from "aws-cdk-lib/aws-kms";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import type { EnvironmentConfig } from "../config/environments.js";

export interface SecretsStackProps extends cdk.StackProps {
  readonly config: EnvironmentConfig;
}

/**
 * All application secrets live in Secrets Manager — never in env files or code.
 * KMS encryption at rest for every secret.
 */
export class SecretsStack extends cdk.Stack {
  public readonly dbSecret: secretsmanager.ISecret;
  public readonly appSecret: secretsmanager.ISecret;

  constructor(scope: Construct, id: string, props: SecretsStackProps) {
    super(scope, id, props);

    const kmsKey = new kms.Key(this, "SecretsKey", {
      alias: `careprep/${props.config.name}/secrets`,
      description: `KMS key for CarePrep ${props.config.name} secrets`,
      enableKeyRotation: true,
      removalPolicy:
        props.config.name === "production" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // Database credentials — auto-generated password
    this.dbSecret = new secretsmanager.Secret(this, "DbSecret", {
      secretName: `careprep/${props.config.name}/db-credentials`,
      description: "RDS PostgreSQL master credentials",
      encryptionKey: kmsKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: "careprep" }),
        generateStringKey: "password",
        excludePunctuation: true,
        passwordLength: 32,
      },
    });

    // Application secrets (JWT key, API keys, etc.)
    this.appSecret = new secretsmanager.Secret(this, "AppSecret", {
      secretName: `careprep/${props.config.name}/app-secrets`,
      description: "Application secrets: JWT key, API keys, TOTP seed",
      encryptionKey: kmsKey,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          JWT_SECRET: "REPLACE_ME",
          TOTP_ENCRYPTION_KEY: "REPLACE_ME",
        }),
        generateStringKey: "_generated",
        excludePunctuation: true,
        passwordLength: 64,
      },
    });
  }
}
