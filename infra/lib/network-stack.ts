import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import type { Construct } from "constructs";
import type { EnvironmentConfig } from "../config/environments.js";

export interface NetworkStackProps extends cdk.StackProps {
  readonly config: EnvironmentConfig;
}

/**
 * VPC with public subnets (ALB) and private subnets (ECS, RDS, Redis).
 * Security groups enforce least-privilege access between tiers.
 */
export class NetworkStack extends cdk.Stack {
  public readonly vpc: ec2.IVpc;
  public readonly albSecurityGroup: ec2.ISecurityGroup;
  public readonly ecsSecurityGroup: ec2.ISecurityGroup;
  public readonly dbSecurityGroup: ec2.ISecurityGroup;
  public readonly redisSecurityGroup: ec2.ISecurityGroup;

  constructor(scope: Construct, id: string, props: NetworkStackProps) {
    super(scope, id, props);

    this.vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: props.config.dbMultiAz ? 3 : 2,
      natGateways: props.config.name === "production" ? 2 : 1,
      subnetConfiguration: [
        { name: "Public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: "Private", subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 24 },
        { name: "Isolated", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    // ALB — internet-facing, HTTPS only
    this.albSecurityGroup = new ec2.SecurityGroup(this, "AlbSg", {
      vpc: this.vpc,
      description: "ALB — accepts HTTPS from internet",
      allowAllOutbound: false,
    });
    this.albSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(443), "HTTPS");

    // ECS tasks — traffic from ALB only
    this.ecsSecurityGroup = new ec2.SecurityGroup(this, "EcsSg", {
      vpc: this.vpc,
      description: "ECS tasks — ingress from ALB only",
    });
    this.ecsSecurityGroup.addIngressRule(this.albSecurityGroup, ec2.Port.tcp(3000), "ALB to ECS");

    // RDS — traffic from ECS only
    this.dbSecurityGroup = new ec2.SecurityGroup(this, "DbSg", {
      vpc: this.vpc,
      description: "RDS PostgreSQL — ingress from ECS only",
      allowAllOutbound: false,
    });
    this.dbSecurityGroup.addIngressRule(this.ecsSecurityGroup, ec2.Port.tcp(5432), "ECS to RDS");

    // Redis — traffic from ECS only
    this.redisSecurityGroup = new ec2.SecurityGroup(this, "RedisSg", {
      vpc: this.vpc,
      description: "ElastiCache Redis — ingress from ECS only",
      allowAllOutbound: false,
    });
    this.redisSecurityGroup.addIngressRule(
      this.ecsSecurityGroup,
      ec2.Port.tcp(6379),
      "ECS to Redis",
    );

    // ALB outbound to ECS only
    this.albSecurityGroup.addEgressRule(this.ecsSecurityGroup, ec2.Port.tcp(3000), "ALB to ECS");
  }
}
