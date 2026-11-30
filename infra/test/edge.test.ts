import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, inlineScriptHashes, SPA_REWRITE } from '../lib/constructs/edge';
import { logicalId, resourcesOfType, stage, synthesize } from './helpers';

// Managed policies have fixed ids, documented by CloudFront.
const CACHING_DISABLED = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const CACHING_OPTIMIZED = '658327ea-f89d-4fab-a63d-7e88639e58f6';
const ALL_VIEWER_EXCEPT_HOST_HEADER = 'b689b0a8-53d0-40ab-baf2-68738e2966ac';

describe.each(['dev', 'prod'] as const)('distribution (%s)', (name) => {
  const s = stage(name);
  const config =
    s.json.Resources[logicalId(s, 'AWS::CloudFront::Distribution')]!.Properties.DistributionConfig;
  const origin = (id: string) => config.Origins.find((candidate: any) => candidate.Id === id);
  const behavior = (pattern: string) =>
    config.CacheBehaviors.find((candidate: any) => candidate.PathPattern === pattern);
  const headers = (policy: { Ref: string }) =>
    s.json.Resources[policy.Ref]!.Properties.ResponseHeadersPolicyConfig as Record<string, any>;
  const customHeader = (policy: { Ref: string }, header: string) =>
    headers(policy).CustomHeadersConfig?.Items.find((item: any) => item.Header === header);

  it('serves the web bucket by default, over HTTPS, as a single-page app', () => {
    const web = config.DefaultCacheBehavior;
    expect(origin(web.TargetOriginId).S3OriginConfig).toBeDefined();
    expect(origin(web.TargetOriginId).OriginAccessControlId).toBeDefined();
    expect(web.ViewerProtocolPolicy).toBe('redirect-to-https');
    expect(web.AllowedMethods).toEqual(['GET', 'HEAD']);
    expect(web.CachePolicyId).toBe(CACHING_OPTIMIZED);
    expect(web.FunctionAssociations).toEqual([
      { EventType: 'viewer-request', FunctionARN: expect.anything() },
    ]);
    expect(config.DefaultRootObject).toBe('index.html');
  });

  it('does not rewrite error responses, so API errors reach the client untouched', () => {
    expect(config.CustomErrorResponses).toBeUndefined();
  });

  it('has exactly the asset and the API behaviours besides the default', () => {
    expect(config.CacheBehaviors.map((b: any) => b.PathPattern)).toEqual(['/assets/*', '/api/*']);
  });

  it('sends /api/* to the HTTP API: never cached, everything forwarded, every method', () => {
    const api = behavior('/api/*');
    const target = origin(api.TargetOriginId);

    expect(JSON.stringify(target.DomainName)).toContain('.execute-api.');
    expect(target.CustomOriginConfig.OriginProtocolPolicy).toBe('https-only');
    expect(api.CachePolicyId).toBe(CACHING_DISABLED);
    expect(api.OriginRequestPolicyId).toBe(ALL_VIEWER_EXCEPT_HOST_HEADER);
    expect([...api.AllowedMethods].sort()).toEqual([
      'DELETE',
      'GET',
      'HEAD',
      'OPTIONS',
      'PATCH',
      'POST',
      'PUT',
    ]);
    expect(api.ViewerProtocolPolicy).toBe('https-only');
    expect(api.FunctionAssociations).toBeUndefined();
  });

  it('identifies itself to the API with a secret header that is not in the template', () => {
    const target = origin(behavior('/api/*').TargetOriginId);
    expect(target.OriginCustomHeaders).toHaveLength(1);
    expect(target.OriginCustomHeaders[0].HeaderName).toBe('X-Origin-Verify');
    expect(JSON.stringify(target.OriginCustomHeaders[0].HeaderValue)).toContain('{{resolve:secretsmanager:');
  });

  it('caches hashed assets forever and revalidates the shell and the service worker', () => {
    expect(customHeader(behavior('/assets/*').ResponseHeadersPolicyId, 'Cache-Control')).toMatchObject({
      Value: 'public, max-age=31536000, immutable',
      Override: true,
    });
    expect(customHeader(config.DefaultCacheBehavior.ResponseHeadersPolicyId, 'Cache-Control')).toMatchObject({
      Value: 'no-cache',
      Override: true,
    });
    // The API decides its own caching headers.
    expect(customHeader(behavior('/api/*').ResponseHeadersPolicyId, 'Cache-Control')).toBeUndefined();
  });

  it('adds the transport security headers to every behaviour', () => {
    const policies = [
      config.DefaultCacheBehavior.ResponseHeadersPolicyId,
      behavior('/assets/*').ResponseHeadersPolicyId,
      behavior('/api/*').ResponseHeadersPolicyId,
    ];
    for (const policy of policies) {
      expect(headers(policy).SecurityHeadersConfig).toMatchObject({
        StrictTransportSecurity: {
          AccessControlMaxAgeSec: 31536000,
          IncludeSubdomains: true,
          Override: true,
        },
        ContentTypeOptions: { Override: true },
        FrameOptions: { FrameOption: 'DENY', Override: true },
        ReferrerPolicy: { ReferrerPolicy: 'strict-origin-when-cross-origin', Override: true },
      });
    }
  });

  it('sets a content security policy on the shell that names the uploads bucket', () => {
    const csp = headers(config.DefaultCacheBehavior.ResponseHeadersPolicyId).SecurityHeadersConfig
      .ContentSecurityPolicy;
    const policy = JSON.stringify(csp.ContentSecurityPolicy);

    expect(csp.Override).toBe(true);
    expect(policy).toMatch(/script-src 'self'( 'sha256-[A-Za-z0-9+/=]+')*;/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain(`https://ascend-${name}-uploads-`);
    expect(resourcesOfType(s, 'AWS::CloudFront::ResponseHeadersPolicy')).toHaveLength(3);
  });
});

describe('custom domain', () => {
  const domain = {
    name: 'ascend.example.com',
    certificateArn: 'arn:aws:acm:us-east-1:111122223333:certificate/00000000-0000-0000-0000-000000000000',
  };
  const s = synthesize('prod', { config: { domain } });

  it('is served with our certificate and a modern TLS policy', () => {
    const config =
      s.json.Resources[logicalId(s, 'AWS::CloudFront::Distribution')]!.Properties.DistributionConfig;
    expect(config.Aliases).toEqual([domain.name]);
    expect(config.ViewerCertificate).toMatchObject({
      AcmCertificateArn: domain.certificateArn,
      MinimumProtocolVersion: 'TLSv1.2_2021',
    });
  });

  it('becomes the origin the API and the uploads bucket trust', () => {
    s.template.hasOutput('SiteUrl', { Value: 'https://ascend.example.com' });
    s.template.hasResourceProperties('AWS::S3::Bucket', {
      CorsConfiguration: { CorsRules: [{ AllowedOrigins: ['https://ascend.example.com'] }] },
    });
  });
});

describe('single-page app rewrite', () => {
  const handler = new Function(`${SPA_REWRITE}; return handler;`)() as (event: {
    request: { uri: string };
  }) => { uri: string };
  const rewrite = (uri: string) => handler({ request: { uri } }).uri;

  it.each(['/', '/today', '/goals/8f3c', '/learn/shows/42/', '/settings'])(
    'serves the shell for %s',
    (uri) => {
      expect(rewrite(uri)).toBe('/index.html');
    },
  );

  it.each(['/index.html', '/sw.js', '/manifest.webmanifest', '/assets/index-BxK2.js', '/icons/icon-192.png'])(
    'leaves the file %s alone',
    (uri) => {
      expect(rewrite(uri)).toBe(uri);
    },
  );
});

describe('content security policy', () => {
  const policy = contentSecurityPolicy(['bucket.s3.us-east-1.amazonaws.com']);

  it('allows scripts from the site only', () => {
    expect(policy).toContain("script-src 'self';");
    expect(policy).not.toMatch(/script-src[^;]*unsafe/);
  });

  it('admits inline scripts by hash only', () => {
    const html =
      '<script type="module" src="/a.js"></script><script>\n  var a = 1;\n</script><script> </script>';
    const hashes = inlineScriptHashes(html);
    // sha256 of "\n  var a = 1;\n", computed independently with openssl.
    expect(hashes).toEqual(["'sha256-wYD6gJuOAPxlJHFvhr2Zk0r9F+gmt8nwaf1uW8o5LTY='"]);
    expect(contentSecurityPolicy([], hashes)).toContain(`script-src 'self' ${hashes[0]};`);
  });

  it('allows connections to the site and the uploads bucket only', () => {
    expect(policy).toContain("connect-src 'self' https://bucket.s3.us-east-1.amazonaws.com;");
  });
});
