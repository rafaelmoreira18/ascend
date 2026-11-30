import { describe, expect, it } from 'vitest';
import {
  actionsOf,
  container,
  logicalId,
  named,
  resourcesOfType,
  stage,
  statementsOfRole,
  taskDefinition,
} from './helpers';

const secretOf = (s: ReturnType<typeof stage>, username: string) =>
  logicalId(s, 'AWS::SecretsManager::Secret', (p) =>
    String(p.GenerateSecretString?.SecretStringTemplate ?? '').includes(`"${username}"`),
  );

describe.each(['dev', 'prod'] as const)('database (%s)', (name) => {
  const s = stage(name);
  const instance = s.json.Resources[logicalId(s, 'AWS::RDS::DBInstance')]!;

  it('is PostgreSQL 17 on a t4g.micro, encrypted, private and backed up', () => {
    expect(instance.Properties).toMatchObject({
      Engine: 'postgres',
      DBInstanceClass: 'db.t4g.micro',
      StorageEncrypted: true,
      PubliclyAccessible: false,
    });
    // The migration bootstrap creates the database, owned by ascend_owner.
    expect(instance.Properties.DBName).toBeUndefined();
    expect(String(instance.Properties.EngineVersion)).toMatch(/^17(\.|$)/);
    expect(instance.Properties.BackupRetentionPeriod).toBeGreaterThanOrEqual(1);
  });

  it('lives in the isolated subnets', () => {
    const group = s.json.Resources[logicalId(s, 'AWS::RDS::DBSubnetGroup')]!.Properties;
    expect(group.SubnetIds).toHaveLength(2);
    for (const subnet of group.SubnetIds) expect(subnet.Ref).toMatch(/isolated/);
  });

  it('refuses connections without TLS', () => {
    s.template.hasResourceProperties('AWS::RDS::DBParameterGroup', {
      Parameters: { 'rds.force_ssl': '1' },
    });
  });

  it('takes the master password from Secrets Manager, never from the template', () => {
    expect(JSON.stringify(instance.Properties.MasterUserPassword)).toContain('{{resolve:secretsmanager:');
    expect(instance.Properties.MasterUsername).toBe('ascend_admin');
  });

  it(name === 'prod' ? 'is protected and snapshotted on deletion' : 'can be torn down', () => {
    expect(instance.Properties.DeletionProtection).toBe(name === 'prod');
    expect(instance.DeletionPolicy).toBe(name === 'prod' ? 'Snapshot' : 'Delete');
    expect(instance.Properties.BackupRetentionPeriod).toBe(name === 'prod' ? 7 : 1);
  });
});

/**
 * Row level security only holds if the API cannot become the table owner. These tests pin the part of
 * that guarantee the infrastructure is responsible for: which task can read which password.
 */
describe.each(['dev', 'prod'] as const)('database credentials (%s)', (name) => {
  const s = stage(name);
  const owner = secretOf(s, 'ascend_owner');
  const runtime = secretOf(s, 'ascend_app');
  // The master secret is referenced through its attachment to the instance.
  const admin = logicalId(s, 'AWS::SecretsManager::SecretTargetAttachment');
  const adminSecret = secretOf(s, 'ascend_admin');

  const api = container(s, /-api$/);
  const migrate = container(s, /-migrate$/);
  const secretRef = (c: Record<string, any>, variable: string) =>
    JSON.stringify(c.Secrets.find((secret: any) => secret.Name === variable)?.ValueFrom);

  it('keeps the owner and the runtime passwords in two different secrets', () => {
    expect(owner).not.toBe(runtime);
    expect(new Set([owner, runtime, adminSecret]).size).toBe(3);
  });

  it('gives the API the runtime password and no other database credential', () => {
    expect(named(api.Secrets).filter((variable) => variable.startsWith('DATABASE'))).toEqual([
      'DATABASE_PASSWORD',
    ]);
    expect(secretRef(api, 'DATABASE_PASSWORD')).toContain(runtime);
    expect(api.Environment).toContainEqual({ Name: 'DATABASE_USER', Value: 'ascend_app' });

    const serialized = JSON.stringify(api);
    expect(serialized).not.toContain(owner);
    expect(serialized).not.toContain(admin);
    expect(serialized).not.toContain(adminSecret);
    expect(serialized).not.toMatch(/DATABASE_(OWNER|ADMIN)/);
  });

  it('does not let the API roles read the owner or the admin secret', () => {
    const definition = taskDefinition(s, /-api$/);
    const roles = [definition.ExecutionRoleArn, definition.TaskRoleArn].map((arn) => arn['Fn::GetAtt'][0]);

    for (const role of roles) {
      const statements = JSON.stringify(statementsOfRole(s, role));
      expect(statements).not.toContain(owner);
      expect(statements).not.toContain(admin);
      expect(statements).not.toContain(adminSecret);
    }
    // The task role itself (what the application code runs as) cannot read any secret at all.
    const taskRoleActions = statementsOfRole(s, roles[1]).flatMap(actionsOf);
    expect(taskRoleActions.filter((action) => action.startsWith('secretsmanager:'))).toEqual([]);
  });

  it('runs migrations as the owner, with a task definition of its own', () => {
    expect(migrate.Command).toEqual(['node', 'dist/database/cli.js', 'migrate']);
    expect(secretRef(migrate, 'DATABASE_OWNER_PASSWORD')).toContain(owner);
    expect(secretRef(migrate, 'DATABASE_ADMIN_PASSWORD')).toContain(admin);
    expect(migrate.Environment).toEqual(
      expect.arrayContaining([
        { Name: 'DATABASE_OWNER_USER', Value: 'ascend_owner' },
        { Name: 'DATABASE_ADMIN_USER', Value: 'ascend_admin' },
        { Name: 'DATABASE_ADMIN_NAME', Value: 'postgres' },
      ]),
    );

    const apiDefinition = taskDefinition(s, /-api$/);
    const migrateDefinition = taskDefinition(s, /-migrate$/);
    expect(migrateDefinition.ExecutionRoleArn).not.toEqual(apiDefinition.ExecutionRoleArn);
    expect(migrateDefinition.TaskRoleArn).not.toEqual(apiDefinition.TaskRoleArn);
  });

  it('gives the migrate task no AWS permissions beyond starting', () => {
    const role = taskDefinition(s, /-migrate$/).TaskRoleArn['Fn::GetAtt'][0];
    expect(statementsOfRole(s, role)).toEqual([]);
  });

  it('writes no password into the template', () => {
    for (const [, secret] of resourcesOfType(s, 'AWS::SecretsManager::Secret')) {
      expect(secret.Properties.SecretString).toBeUndefined();
      expect(secret.Properties.GenerateSecretString).toBeDefined();
    }
  });
});
