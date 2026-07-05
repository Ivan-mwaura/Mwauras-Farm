import { createApp } from './app';
import { env } from './config/env';
import { pingDatabase, closePool } from './db/client';
import { logger } from './shared/logger';

async function bootstrap(): Promise<void> {
  const app = createApp();

  if (!(await pingDatabase())) {
    logger.warn('Database not reachable on boot — check DATABASE_URL / MySQL is running');
  }

  // Passenger (cPanel/CloudLinux) injects the port to listen on via PORT — honour
  // it verbatim (it may even be a socket path); fall back to the configured port.
  const listenOn = process.env.PORT ?? env.PORT;
  const server = app.listen(listenOn as never, () => {
    logger.info(`Mwaura's Farm API listening on ${listenOn} (${env.NODE_ENV})`);
  });

  // Graceful shutdown — drain connections, close the pool.
  const shutdown = (signal: string) => {
    logger.info(`${signal} received — shutting down…`);
    server.close(async () => {
      await closePool();
      logger.info('Closed. Bye 👋');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Never crash silently — log, and exit on a truly uncaught error so the
  // process manager can restart cleanly.
  process.on('unhandledRejection', (reason) => logger.error({ reason }, 'Unhandled promise rejection'));
  process.on('uncaughtException', (err) => {
    logger.error({ err }, 'Uncaught exception — exiting');
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
