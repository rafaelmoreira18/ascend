import type { ExecutionContext } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { AppConfig } from '../config/app-config';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The global ceiling: every route, per IP. Stricter routes override it with the decorators below. */
export function throttlerOptions(config: AppConfig): ThrottlerModuleOptions {
  return { throttlers: [{ name: 'default', ttl: MINUTE, limit: config.throttle.globalPerMinute }] };
}

/** The express app carries the config under this name so the per-route limits can be read per request. */
export const CONFIG_SETTING = 'ascend config';

function configOf(context: ExecutionContext): AppConfig {
  const request = context.switchToHttp().getRequest<{ app: { get(name: string): unknown } }>();
  return request.app.get(CONFIG_SETTING) as AppConfig;
}

/** Creating a demo account is the most expensive public action: a handful per IP per hour. */
export const DemoThrottle = () =>
  Throttle({
    default: { ttl: HOUR, limit: (context: ExecutionContext) => configOf(context).throttle.demoPerHour },
  });

/** Each request sends an e-mail: limited per IP here, and per address in the service. */
export const MagicLinkThrottle = () =>
  Throttle({
    default: { ttl: HOUR, limit: (context: ExecutionContext) => configOf(context).throttle.magicLinkPerHour },
  });
