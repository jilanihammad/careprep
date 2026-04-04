#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { environments } from "../config/environments.js";
import { NetworkStack } from "../lib/network-stack.js";
import { SecretsStack } from "../lib/secrets-stack.js";
import { DatabaseStack } from "../lib/database-stack.js";
import { ComputeStack } from "../lib/compute-stack.js";
import { CdnStack } from "../lib/cdn-stack.js";
import { MonitoringStack } from "../lib/monitoring-stack.js";

const app = new cdk.App();

const envName = app.node.tryGetContext("env") ?? "dev";
const config = environments[envName];

if (!config) {
  throw new Error(`Unknown environment: ${envName}. Use dev | staging | production`);
}

const env: cdk.Environment = {
  account: config.account,
  region: config.region,
};

const prefix = `CarePrep-${config.name}`;

const network = new NetworkStack(app, `${prefix}-Network`, { env, config });

const secrets = new SecretsStack(app, `${prefix}-Secrets`, { env, config });

const database = new DatabaseStack(app, `${prefix}-Database`, {
  env,
  config,
  vpc: network.vpc,
  dbSecurityGroup: network.dbSecurityGroup,
  redisSecurityGroup: network.redisSecurityGroup,
  dbSecret: secrets.dbSecret,
});

const compute = new ComputeStack(app, `${prefix}-Compute`, {
  env,
  config,
  vpc: network.vpc,
  ecsSecurityGroup: network.ecsSecurityGroup,
  albSecurityGroup: network.albSecurityGroup,
  dbSecret: secrets.dbSecret,
  appSecret: secrets.appSecret,
  dbEndpoint: database.dbEndpoint,
  redisEndpoint: database.redisEndpoint,
});

new CdnStack(app, `${prefix}-CDN`, {
  env,
  config,
});

new MonitoringStack(app, `${prefix}-Monitoring`, {
  env,
  config,
  ecsService: compute.ecsService,
  dbInstance: database.dbInstance,
  targetGroup: compute.targetGroup,
});

app.synth();
