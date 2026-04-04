import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecr from "aws-cdk-lib/aws-ecr";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import type { EnvironmentConfig } from "../config/environments.js";

export interface ComputeStackProps extends cdk.StackProps {
  readonly config: EnvironmentConfig;
  readonly vpc: ec2.IVpc;
  readonly ecsSecurityGroup: ec2.ISecurityGroup;
  readonly albSecurityGroup: ec2.ISecurityGroup;
  readonly dbSecret: secretsmanager.ISecret;
  readonly appSecret: secretsmanager.ISecret;
  readonly dbEndpoint: string;
  readonly redisEndpoint: string;
}

/**
 * ECS Fargate for the API. ALB with HTTPS listener + health checks.
 * Secrets injected from Secrets Manager — never as plaintext env vars.
 * Health checks detect failures within 30 seconds.
 */
export class ComputeStack extends cdk.Stack {
  public readonly ecsService: ecs.IBaseService;
  public readonly targetGroup: elbv2.IApplicationTargetGroup;

  constructor(scope: Construct, id: string, props: ComputeStackProps) {
    super(scope, id, props);

    const cluster = new ecs.Cluster(this, "Cluster", { vpc: props.vpc });

    const repo = new ecr.Repository(this, "ApiRepo", {
      repositoryName: `careprep-api-${props.config.name}`,
      removalPolicy:
        props.config.name === "production" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      imageScanOnPush: true,
    });

    const taskDef = new ecs.FargateTaskDefinition(this, "ApiTask", {
      cpu: props.config.ecsCpu,
      memoryLimitMiB: props.config.ecsMemory,
    });

    props.dbSecret.grantRead(taskDef.taskRole);
    props.appSecret.grantRead(taskDef.taskRole);

    taskDef.addContainer("api", {
      image: ecs.ContainerImage.fromEcrRepository(repo, "latest"),
      portMappings: [{ containerPort: 3000, protocol: ecs.Protocol.TCP }],
      environment: {
        NODE_ENV: props.config.name === "production" ? "production" : "development",
        DB_HOST: props.dbEndpoint,
        REDIS_HOST: props.redisEndpoint,
      },
      secrets: {
        DB_PASSWORD: ecs.Secret.fromSecretsManager(props.dbSecret, "password"),
        JWT_SECRET: ecs.Secret.fromSecretsManager(props.appSecret, "JWT_SECRET"),
      },
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: "careprep-api",
        logRetention: logs.RetentionDays.THIRTY_DAYS,
      }),
      healthCheck: {
        command: ["CMD-SHELL", "curl -f http://localhost:3000/health || exit 1"],
        interval: cdk.Duration.seconds(10),
        timeout: cdk.Duration.seconds(5),
        retries: 3,
        startPeriod: cdk.Duration.seconds(30),
      },
    });

    const service = new ecs.FargateService(this, "ApiService", {
      cluster,
      taskDefinition: taskDef,
      desiredCount: props.config.ecsDesiredCount,
      securityGroups: [props.ecsSecurityGroup],
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      circuitBreaker: { enable: true, rollback: true },
      enableExecuteCommand: props.config.name !== "production",
    });
    this.ecsService = service;

    // ALB + listener
    const alb = new elbv2.ApplicationLoadBalancer(this, "Alb", {
      vpc: props.vpc,
      internetFacing: true,
      securityGroup: props.albSecurityGroup,
    });

    const listener = alb.addListener("HttpsListener", {
      port: 443,
      protocol: elbv2.ApplicationProtocol.HTTPS,
      sslPolicy: elbv2.SslPolicy.TLS13_RES,
    });

    this.targetGroup = listener.addTargets("ApiTargets", {
      port: 3000,
      targets: [service],
      healthCheck: {
        path: "/health",
        interval: cdk.Duration.seconds(10),
        healthyThresholdCount: 2,
        unhealthyThresholdCount: 3,
        timeout: cdk.Duration.seconds(5),
      },
      deregistrationDelay: cdk.Duration.seconds(30),
    });
  }
}
