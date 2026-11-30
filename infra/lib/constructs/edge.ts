import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { Duration } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import type { StageConfig } from '../config';

export const ORIGIN_VERIFY_HEADER = 'X-Origin-Verify';

export interface EdgeProps {
  readonly config: StageConfig;
  readonly webBucket: s3.IBucket;
  /** Host of the HTTP API default endpoint. */
  readonly apiDomainName: string;
  /** Hosts the browser may send presigned uploads to. */
  readonly uploadHosts: readonly string[];
  readonly originVerifySecret: secretsmanager.ISecret;
}

/**
 * A path whose last segment has no extension is a client-side route and gets the app shell. Done in a
 * viewer-request function instead of custom error responses, because those are distribution-wide and
 * would turn the API's own 403 and 404 into `index.html`.
 */
export const SPA_REWRITE = `
function handler(event) {
  var request = event.request;
  var lastSegment = request.uri.substring(request.uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
`.trim();

/**
 * CSP hashes of the inline scripts of an HTML document. The web's index.html applies the stored theme
 * before the first paint with a small inline script; a hash admits exactly that script and no other.
 */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = match[1] ?? '';
    if (body.trim()) hashes.push(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  return hashes;
}

/** The built index.html when the web has been built (as in the deploy workflow), its source otherwise. */
export function webShellScriptHashes(webRoot = path.resolve(__dirname, '../../../apps/web')): string[] {
  const file = [path.join(webRoot, 'dist/index.html'), path.join(webRoot, 'index.html')].find(existsSync);
  return file ? inlineScriptHashes(readFileSync(file, 'utf8')) : [];
}

export function contentSecurityPolicy(
  uploadHosts: readonly string[],
  scriptHashes: readonly string[] = [],
): string {
  const uploads = uploadHosts.map((host) => `https://${host}`).join(' ');
  return [
    "default-src 'self'",
    ["script-src 'self'", ...scriptHashes].join(' '),
    // Components set a few dynamic values (progress, chart geometry) through style attributes.
    "style-src 'self' 'unsafe-inline'",
    // Podcast artwork and presigned vision-board images come from hosts we do not control.
    "img-src 'self' data: blob: https:",
    // Audio is never proxied: episodes play from each publisher's host.
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${uploads}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/**
 * One distribution, one origin for the browser: static files from S3, `/api/*` from the HTTP API.
 * That is what makes the session cookie first-party and removes CORS from the picture.
 */
export class Edge extends Construct {
  readonly distribution: cloudfront.Distribution;
  /** `https://` plus the custom domain, or the CloudFront domain when none is configured. */
  readonly origin: string;

  constructor(scope: Construct, id: string, props: EdgeProps) {
    super(scope, id);
    const { config } = props;
    const name = (suffix: string) => `ascend-${config.stage}-${suffix}`;

    const security: cloudfront.ResponseSecurityHeadersBehavior = {
      strictTransportSecurity: {
        accessControlMaxAge: Duration.days(365),
        includeSubdomains: true,
        override: true,
      },
      contentTypeOptions: { override: true },
      frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
      referrerPolicy: {
        referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
        override: true,
      },
    };
    const permissionsPolicy = {
      header: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
      override: true,
    };
    const cacheControl = (value: string) => ({ header: 'Cache-Control', value, override: true });

    // index.html, the service worker and the manifest: always revalidated, so a deploy is seen at once.
    const shellHeaders = new cloudfront.ResponseHeadersPolicy(this, 'ShellHeaders', {
      responseHeadersPolicyName: name('shell'),
      comment: 'Security headers and no-cache for the app shell',
      securityHeadersBehavior: {
        ...security,
        contentSecurityPolicy: {
          contentSecurityPolicy: contentSecurityPolicy(props.uploadHosts, webShellScriptHashes()),
          override: true,
        },
      },
      customHeadersBehavior: { customHeaders: [permissionsPolicy, cacheControl('no-cache')] },
    });

    // Vite names everything under /assets by content hash: safe to cache forever.
    const assetHeaders = new cloudfront.ResponseHeadersPolicy(this, 'AssetHeaders', {
      responseHeadersPolicyName: name('assets'),
      comment: 'Security headers and immutable caching for hashed assets',
      securityHeadersBehavior: security,
      customHeadersBehavior: {
        customHeaders: [cacheControl('public, max-age=31536000, immutable')],
      },
    });

    // The API sets its own cache and content headers; the edge only guarantees the transport ones.
    const apiHeaders = new cloudfront.ResponseHeadersPolicy(this, 'ApiHeaders', {
      responseHeadersPolicyName: name('api'),
      comment: 'Transport security headers for API responses',
      securityHeadersBehavior: security,
    });

    const spaRewrite = new cloudfront.Function(this, 'SpaRewrite', {
      functionName: name('spa-rewrite'),
      comment: 'Serves index.html for client-side routes',
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(SPA_REWRITE),
    });

    const webOrigin = origins.S3BucketOrigin.withOriginAccessControl(props.webBucket);
    const apiOrigin = new origins.HttpOrigin(props.apiDomainName, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
      originSslProtocols: [cloudfront.OriginSslPolicy.TLS_V1_2],
      customHeaders: { [ORIGIN_VERIFY_HEADER]: props.originVerifySecret.secretValue.unsafeUnwrap() },
    });

    const web = {
      origin: webOrigin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      compress: true,
    } satisfies cloudfront.BehaviorOptions;

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: `Ascend ${config.stage}`,
      defaultRootObject: 'index.html',
      ...(config.domain
        ? {
            domainNames: [config.domain.name],
            certificate: acm.Certificate.fromCertificateArn(
              this,
              'Certificate',
              config.domain.certificateArn,
            ),
            // Only applies with a certificate of our own; the default CloudFront one has a fixed policy.
            minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
          }
        : {}),
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        ...web,
        responseHeadersPolicy: shellHeaders,
        functionAssociations: [
          { function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        '/assets/*': { ...web, responseHeadersPolicy: assetHeaders },
        '/api/*': {
          origin: apiOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          // Never cached; cookies, query strings and every header except Host reach the API.
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy: apiHeaders,
          compress: true,
        },
      },
    });

    this.origin = `https://${config.domain?.name ?? this.distribution.distributionDomainName}`;
  }
}
