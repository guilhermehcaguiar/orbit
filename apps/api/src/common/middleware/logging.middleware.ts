import { Injectable, NestMiddleware } from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { LoggerService } from '../../logger/logger.service.js';
import type { NextFunction, RequestWithId } from './request-id.middleware.js';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  constructor(private readonly logger: LoggerService) {}

  use(req: RequestWithId, res: ServerResponse, next: NextFunction): void {
    const startTime = process.hrtime.bigint();
    const requestId = req.requestId ?? 'unknown';
    // Query strings and arbitrary headers can contain credentials or academic data.
    let logged = false;
    const logRequest = () => {
      if (logged) return;
      logged = true;
      const path = req.url?.split('?')[0] ?? '/';
      this.logger.log(`${req.method} ${path} ${res.statusCode}`, {
        method: req.method,
        url: path,
        statusCode: res.statusCode,
        durationMs: Math.round(Number(process.hrtime.bigint() - startTime) / 10_000) / 100,
        requestId,
      });
    };
    res.on('finish', logRequest);
    res.on('close', logRequest);
    next();
  }
}
