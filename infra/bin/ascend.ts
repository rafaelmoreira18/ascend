#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { AscendStack } from '../lib/ascend-stack';
import { stackName, stages, type StageName } from '../lib/config';
import { GithubOidcStack } from '../lib/github-oidc-stack';

const app = new App();

// Context, so a one-off value never has to be committed:
//   cdk deploy Ascend-dev -c ascend:apiDesiredCount=0
const desiredCount = app.node.tryGetContext('ascend:apiDesiredCount');
const githubRepository = (app.node.tryGetContext('ascend:githubRepository') as string | null) || undefined;

// The account comes from the caller's credentials at deploy time. Synthesis needs none: without an
// account the templates use the AWS::AccountId pseudo parameter, and nothing here does a context lookup.
const account = process.env.CDK_DEFAULT_ACCOUNT;

for (const stage of Object.keys(stages) as StageName[]) {
  const config = stages[stage];
  new AscendStack(app, stackName(stage), {
    config,
    env: { account, region: config.region },
    description: `Ascend ${stage}: network, database, API on Fargate, web and edge`,
    terminationProtection: config.retainData,
    apiDesiredCount: desiredCount === undefined ? undefined : Number(desiredCount),
    githubRepository,
  });
}

if (githubRepository) {
  new GithubOidcStack(app, 'Ascend-github-oidc', {
    env: { account, region: stages.prod.region },
    description: 'GitHub Actions OIDC identity provider (one per account)',
  });
}
