import { describe, expect, it } from 'vitest';
import { getAtt, logicalId, resourcesOfType, stage } from './helpers';

describe.each(['dev', 'prod'] as const)('buckets (%s)', (name) => {
  const s = stage(name);
  const buckets = resourcesOfType(s, 'AWS::S3::Bucket');
  const uploadsId = logicalId(s, 'AWS::S3::Bucket', (p) => p.CorsConfiguration !== undefined);
  const webId = logicalId(s, 'AWS::S3::Bucket', (p) => p.CorsConfiguration === undefined);
  const uploads = s.json.Resources[uploadsId]!;
  const policyOf = (bucketId: string) =>
    s.json.Resources[logicalId(s, 'AWS::S3::BucketPolicy', (p) => p.Bucket.Ref === bucketId)]!.Properties
      .PolicyDocument.Statement as Array<Record<string, any>>;

  it('are two, both private, encrypted and without website hosting', () => {
    expect(buckets).toHaveLength(2);
    for (const [, bucket] of buckets) {
      expect(bucket.Properties.PublicAccessBlockConfiguration).toEqual({
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      });
      expect(bucket.Properties.BucketEncryption).toBeDefined();
      expect(bucket.Properties.WebsiteConfiguration).toBeUndefined();
      expect(bucket.Properties.AccessControl).toBeUndefined();
      expect(bucket.Properties.OwnershipControls.Rules[0].ObjectOwnership).toBe('BucketOwnerEnforced');
    }
  });

  it('refuse plain HTTP', () => {
    for (const [id] of buckets) {
      expect(policyOf(id)).toContainEqual(
        expect.objectContaining({
          Effect: 'Deny',
          Principal: { AWS: '*' },
          Condition: { Bool: { 'aws:SecureTransport': 'false' } },
        }),
      );
    }
  });

  it('never allow an anonymous principal', () => {
    for (const [id] of buckets) {
      const allows = policyOf(id).filter((statement) => statement.Effect === 'Allow');
      for (const statement of allows) {
        expect(statement.Principal).not.toEqual('*');
        expect(statement.Principal).not.toEqual({ AWS: '*' });
      }
    }
  });

  it('open the web bucket to this distribution only, through origin access control', () => {
    const distribution = logicalId(s, 'AWS::CloudFront::Distribution');
    const read = policyOf(webId).filter(
      (statement) =>
        statement.Effect === 'Allow' && statement.Principal?.Service === 'cloudfront.amazonaws.com',
    );

    expect(read).toHaveLength(1);
    expect(read[0]!.Action).toBe('s3:GetObject');
    expect(JSON.stringify(read[0]!.Condition.StringEquals['AWS:SourceArn'])).toContain(distribution);
    s.template.resourceCountIs('AWS::CloudFront::CloudFrontOriginAccessIdentity', 0);
    s.template.hasResourceProperties('AWS::CloudFront::OriginAccessControl', {
      OriginAccessControlConfig: { OriginAccessControlOriginType: 's3', SigningBehavior: 'always' },
    });
  });

  it('accept browser uploads from the site origin only', () => {
    const rules = uploads.Properties.CorsConfiguration.CorsRules;
    const distribution = logicalId(s, 'AWS::CloudFront::Distribution');

    expect(rules).toHaveLength(1);
    expect(rules[0].AllowedMethods).toContain('PUT');
    expect(rules[0].AllowedOrigins).toEqual([
      { 'Fn::Join': ['', ['https://', getAtt(distribution, 'DomainName')]] },
    ]);
  });

  it('clean up uploads that were never completed', () => {
    expect(uploads.Properties.LifecycleConfiguration.Rules).toContainEqual(
      expect.objectContaining({
        AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 },
        Status: 'Enabled',
      }),
    );
  });

  it(
    name === 'prod' ? 'keep the uploads when the stack is deleted' : 'delete the uploads with the stack',
    () => {
      expect(uploads.DeletionPolicy).toBe(name === 'prod' ? 'Retain' : 'Delete');
      expect(s.json.Resources[webId]!.DeletionPolicy).toBe('Delete');
    },
  );
});
