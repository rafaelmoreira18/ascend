import { App } from 'aws-cdk-lib';
import { Annotations, Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { AscendStack } from '../lib/ascend-stack';
import { stackName, stages, type StageName } from '../lib/config';
import { GithubOidcStack } from '../lib/github-oidc-stack';
import {
  actionsOf,
  cdkContext,
  findCycle,
  logicalId,
  type Resource,
  statementsOfRole,
  synthesize,
} from './helpers';

describe('the whole app', () => {
  const app = new App({ context: cdkContext });
  const stacks = (Object.keys(stages) as StageName[]).map(
    (stage) =>
      new AscendStack(app, stackName(stage), {
        config: stages[stage],
        env: { region: stages[stage].region },
      }),
  );
  const assembly = app.synth();

  it('synthesizes both stages without any lookup that would need credentials', () => {
    expect(assembly.stacks.map((stack) => stack.stackName).sort()).toEqual(['Ascend-dev', 'Ascend-prod']);
    expect(assembly.manifest.missing ?? []).toEqual([]);
  });

  it('raises no errors and no warnings', () => {
    for (const stack of stacks) {
      expect(Annotations.fromStack(stack).findError('*', Match.anyValue())).toEqual([]);
      expect(Annotations.fromStack(stack).findWarning('*', Match.anyValue())).toEqual([]);
    }
  });

  it('has no dependency cycle between resources, with or without the optional parts', () => {
    const variants = [
      ...stacks.map((stack) => Template.fromStack(stack).toJSON().Resources as Record<string, Resource>),
      synthesize('prod', {
        config: {
          domain: {
            name: 'ascend.example.com',
            certificateArn: 'arn:aws:acm:us-east-1:111122223333:certificate/x',
          },
          mail: { identity: 'example.com', from: 'Ascend <no-reply@example.com>' },
          alarmEmail: 'ops@example.com',
        },
        props: { githubRepository: 'acme/ascend' },
      }).json.Resources,
    ];
    for (const resources of variants) expect(findCycle(resources)).toBeUndefined();
  });

  it('detects a cycle when there is one', () => {
    const cycle = findCycle({
      A: { Type: 'T', Properties: { x: { Ref: 'B' } } },
      B: { Type: 'T', Properties: { x: { 'Fn::Sub': 'arn:${C.Arn}' } } },
      C: { Type: 'T', Properties: {}, DependsOn: ['A'] },
    });
    expect(cycle).toEqual(['A', 'B', 'C', 'A']);
  });

  it('defaults to us-east-1 and keeps the two stages on separate networks', () => {
    expect(stages.dev.region).toBe('us-east-1');
    expect(stages.prod.region).toBe('us-east-1');
    expect(stages.dev.vpcCidr).not.toBe(stages.prod.vpcCidr);
  });
});

describe('GitHub deploy role', () => {
  it('does not exist unless a repository is configured', () => {
    const s = synthesize('prod');
    expect(s.json.Outputs.DeployRoleArn).toBeUndefined();
    expect(JSON.stringify(s.json.Resources)).not.toContain('token.actions.githubusercontent.com');
  });

  const s = synthesize('prod', { props: { githubRepository: 'acme/ascend' } });
  const roleId = logicalId(s, 'AWS::IAM::Role', (p) => p.RoleName === 'ascend-prod-github-deploy');
  const statements = statementsOfRole(s, roleId);

  it('trusts only this repository, in the environment named after the stage, through OIDC', () => {
    const trust = s.json.Resources[roleId]!.Properties.AssumeRolePolicyDocument.Statement;
    expect(trust).toHaveLength(1);
    expect(trust[0].Action).toBe('sts:AssumeRoleWithWebIdentity');
    expect(JSON.stringify(trust[0].Principal.Federated)).toContain(
      'oidc-provider/token.actions.githubusercontent.com',
    );
    expect(trust[0].Condition).toEqual({
      StringEquals: {
        'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
        'token.actions.githubusercontent.com:sub': 'repo:acme/ascend:environment:prod',
      },
    });
  });

  it('has no wildcard resource and no administrative action', () => {
    for (const statement of statements) {
      expect(statement.Resource).not.toBe('*');
      for (const action of actionsOf(statement)) expect(action).not.toMatch(/\*/);
    }
    const actions = statements.flatMap(actionsOf);
    expect(actions.filter((action) => action.startsWith('iam:'))).toEqual(['iam:PassRole']);
    expect(actions).not.toContain('secretsmanager:GetSecretValue');
  });

  it('can run the migrate task definition only, and only in this cluster', () => {
    const run = statements.find((statement) => actionsOf(statement).includes('ecs:RunTask'))!;
    expect(JSON.stringify(run.Resource)).toContain('task-definition/ascend-prod-migrate:*');
    expect(run.Condition.ArnEquals['ecs:cluster']).toBeDefined();
  });

  it('is exported for the workflow', () => {
    expect(s.json.Outputs.DeployRoleArn).toBeDefined();
  });

  it('relies on one identity provider per account, in a stack of its own', () => {
    const app = new App({ context: cdkContext });
    const template = Template.fromStack(new GithubOidcStack(app, 'Ascend-github-oidc', {}));
    template.hasResourceProperties('AWS::IAM::OIDCProvider', {
      Url: 'https://token.actions.githubusercontent.com',
      ClientIdList: ['sts.amazonaws.com'],
    });
    s.template.resourceCountIs('AWS::IAM::OIDCProvider', 0);
  });
});
