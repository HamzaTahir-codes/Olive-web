import { buildApp } from './app';
import { config } from './config';

async function main() {
  const cfg = config();
  const app = await buildApp({ config: cfg });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'shutting down: draining connections');
    // Hard stop if draining takes too long (k8s terminationGracePeriodSeconds is 90s).
    const force = setTimeout(() => {
      app.log.error('forced shutdown after timeout');
      process.exit(1);
    }, cfg.SHUTDOWN_TIMEOUT_MS);
    force.unref();
    try {
      await app.close(); // stops accepting, waits for in-flight requests, runs onClose (Prisma/Redis/queues)
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'error during shutdown');
      process.exit(1);
    }
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandledRejection'));

  await app.listen({ port: cfg.PORT, host: cfg.HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
