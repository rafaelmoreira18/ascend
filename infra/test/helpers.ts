import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { AscendStack, type AscendStackProps } from '../lib/ascend-stack';
import { stackName, stages, type StageConfig, type StageName } from '../lib/config';

/** The feature flags of cdk.json, so the templates under test are the ones that get deployed. */
export const cdkContext: Record<string, unknown> = JSON.parse(
  readFileSync(path.resolve(__dirname, '../cdk.json'), 'utf8'),
).context;

export type Resource = { Type: string; Properties: Record<string, any>; [key: string]: any };

export interface Synthesized {
  readonly stack: AscendStack;
  readonly template: Template;
  readonly json: { Resources: Record<string, Resource>; Outputs: Record<string, any> };
}

export function synthesize(
  stage: StageName,
  options: { config?: Partial<StageConfig>; props?: Partial<AscendStackProps> } = {},
): Synthesized {
  const app = new App({ context: cdkContext });
  const config = { ...stages[stage], ...options.config };
  const stack = new AscendStack(app, stackName(stage), {
    config,
    env: { region: config.region },
    ...options.props,
  });
  const template = Template.fromStack(stack);
  return { stack, template, json: template.toJSON() as Synthesized['json'] };
}

const cache = new Map<StageName, Synthesized>();

/** The unmodified stage, synthesized once per test file. */
export function stage(name: StageName): Synthesized {
  let synthesized = cache.get(name);
  if (!synthesized) cache.set(name, (synthesized = synthesize(name)));
  return synthesized;
}

export function resourcesOfType(s: Synthesized, type: string): Array<[string, Resource]> {
  return Object.entries(s.json.Resources).filter(([, resource]) => resource.Type === type);
}

/** Logical id of the only resource of `type` that satisfies `predicate`. */
export function logicalId(
  s: Synthesized,
  type: string,
  predicate: (properties: Record<string, any>) => boolean = () => true,
): string {
  const matches = resourcesOfType(s, type).filter(([, resource]) => predicate(resource.Properties ?? {}));
  if (matches.length !== 1) throw new Error(`Expected one ${type}, found ${matches.length}`);
  return matches[0]![0];
}

export const securityGroupId = (s: Synthesized, description: RegExp): string =>
  logicalId(s, 'AWS::EC2::SecurityGroup', (p) => description.test(p.GroupDescription));

export const ref = (id: string) => ({ Ref: id });
export const getAtt = (id: string, attribute: string) => ({ 'Fn::GetAtt': [id, attribute] });

/** Every IAM statement attached to `roleId`, inline or through an AWS::IAM::Policy. */
export function statementsOfRole(s: Synthesized, roleId: string): Array<Record<string, any>> {
  const inline = (s.json.Resources[roleId]?.Properties.Policies ?? []).flatMap(
    (policy: any) => policy.PolicyDocument.Statement,
  );
  const attached = resourcesOfType(s, 'AWS::IAM::Policy')
    .filter(([, policy]) => JSON.stringify(policy.Properties.Roles).includes(`"${roleId}"`))
    .flatMap(([, policy]) => policy.Properties.PolicyDocument.Statement);
  return [...inline, ...attached];
}

export const actionsOf = (statement: Record<string, any>): string[] => [statement.Action].flat();

export function container(s: Synthesized, family: RegExp): Record<string, any> {
  const id = logicalId(s, 'AWS::ECS::TaskDefinition', (p) => family.test(p.Family));
  return s.json.Resources[id]!.Properties.ContainerDefinitions[0];
}

export function taskDefinition(s: Synthesized, family: RegExp): Record<string, any> {
  return s.json.Resources[logicalId(s, 'AWS::ECS::TaskDefinition', (p) => family.test(p.Family))]!.Properties;
}

/**
 * Logical ids a resource depends on, the way CloudFormation sees it: `Ref`, `Fn::GetAtt`, `${...}` inside
 * `Fn::Sub`, and `DependsOn`.
 */
export function dependenciesOf(resource: Resource, ids: ReadonlySet<string>): Set<string> {
  const found = new Set<string>();
  const add = (id: unknown) => {
    if (typeof id === 'string' && ids.has(id)) found.add(id);
  };
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'Ref') add(value);
      else if (key === 'Fn::GetAtt') add(Array.isArray(value) ? value[0] : String(value).split('.')[0]);
      else if (key === 'Fn::Sub') {
        const text = Array.isArray(value) ? value[0] : value;
        for (const match of String(text).matchAll(/\$\{([A-Za-z0-9]+)(\.[^}]*)?\}/g)) add(match[1]);
        if (Array.isArray(value)) walk(value[1]);
      } else walk(value);
    }
  };
  walk(resource.Properties);
  [resource.DependsOn ?? []].flat().forEach(add);
  return found;
}

/** A dependency cycle between resources, or undefined. CloudFormation rejects these only at deploy time. */
export function findCycle(resources: Record<string, Resource>): string[] | undefined {
  const ids = new Set(Object.keys(resources));
  const state = new Map<string, 'visiting' | 'done'>();
  const path: string[] = [];

  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') return undefined;
    if (state.get(id) === 'visiting') return [...path.slice(path.indexOf(id)), id];
    state.set(id, 'visiting');
    path.push(id);
    for (const dependency of dependenciesOf(resources[id]!, ids)) {
      const cycle = visit(dependency);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(id, 'done');
    return undefined;
  };

  for (const id of ids) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return undefined;
}

export const named = (items: Array<{ Name: string }>): string[] => items.map((item) => item.Name).sort();
