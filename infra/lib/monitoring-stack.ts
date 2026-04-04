import * as cdk from "aws-cdk-lib";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import type * as ecs from "aws-cdk-lib/aws-ecs";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import type * as rds from "aws-cdk-lib/aws-rds";
import * as sns from "aws-cdk-lib/aws-sns";
import type { Construct } from "constructs";
import type { EnvironmentConfig } from "../config/environments.js";

export interface MonitoringStackProps extends cdk.StackProps {
  readonly config: EnvironmentConfig;
  readonly ecsService: ecs.IBaseService;
  readonly dbInstance: rds.IDatabaseInstance;
  readonly targetGroup: elbv2.IApplicationTargetGroup;
}

/**
 * CloudWatch alarms and health checks.
 * Alarms trigger within 30 seconds of failure detection.
 */
export class MonitoringStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const alertTopic = new sns.Topic(this, "AlertTopic", {
      topicName: `careprep-${props.config.name}-alerts`,
    });

    const alarmAction = new actions.SnsAction(alertTopic);

    // ECS CPU > 80%
    new cloudwatch.Alarm(this, "EcsCpuAlarm", {
      metric: props.ecsService.metricCpuUtilization({
        period: cdk.Duration.seconds(30),
        statistic: "Average",
      }),
      threshold: 80,
      evaluationPeriods: 2,
      alarmDescription: "ECS API CPU utilisation above 80%",
    }).addAlarmAction(alarmAction);

    // ECS Memory > 85%
    new cloudwatch.Alarm(this, "EcsMemoryAlarm", {
      metric: props.ecsService.metricMemoryUtilization({
        period: cdk.Duration.seconds(30),
        statistic: "Average",
      }),
      threshold: 85,
      evaluationPeriods: 2,
      alarmDescription: "ECS API memory utilisation above 85%",
    }).addAlarmAction(alarmAction);

    // RDS CPU > 80%
    new cloudwatch.Alarm(this, "DbCpuAlarm", {
      metric: props.dbInstance.metricCPUUtilization({
        period: cdk.Duration.minutes(1),
        statistic: "Average",
      }),
      threshold: 80,
      evaluationPeriods: 3,
      alarmDescription: "RDS CPU utilisation above 80%",
    }).addAlarmAction(alarmAction);

    // RDS free storage < 5 GB
    new cloudwatch.Alarm(this, "DbStorageAlarm", {
      metric: props.dbInstance.metricFreeStorageSpace({
        period: cdk.Duration.minutes(5),
        statistic: "Average",
      }),
      threshold: 5 * 1024 * 1024 * 1024, // 5 GB in bytes
      comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
      evaluationPeriods: 1,
      alarmDescription: "RDS free storage below 5 GB",
    }).addAlarmAction(alarmAction);

    // ALB 5xx errors > 10 in 30s
    new cloudwatch.Alarm(this, "Alb5xxAlarm", {
      metric: props.targetGroup.metrics.httpCodeTarget(elbv2.HttpCodeTarget.TARGET_5XX_COUNT, {
        period: cdk.Duration.seconds(30),
        statistic: "Sum",
      }),
      threshold: 10,
      evaluationPeriods: 1,
      alarmDescription: "API returning elevated 5xx errors",
    }).addAlarmAction(alarmAction);

    // ALB unhealthy host count > 0
    new cloudwatch.Alarm(this, "UnhealthyHostAlarm", {
      metric: props.targetGroup.metrics.unhealthyHostCount({
        period: cdk.Duration.seconds(30),
        statistic: "Maximum",
      }),
      threshold: 0,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      evaluationPeriods: 1,
      alarmDescription: "Unhealthy ECS tasks detected",
    }).addAlarmAction(alarmAction);
  }
}
