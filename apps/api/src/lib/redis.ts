import { Cluster, Redis, type ClusterOptions, type RedisOptions } from 'ioredis';

/** Either a single node / replication-group client or an ElastiCache cluster-mode client. */
export type RedisClient = Redis | Cluster;

/** BullMQ key prefix — hash-tagged so all keys of a queue land in one cluster slot. */
export const BULL_PREFIX = '{olivia}';

function parse(url: string) {
  const u = new URL(url);
  const tls = u.protocol === 'rediss:';
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : undefined,
    tls,
  };
}

/**
 * @param forBullmq BullMQ requires maxRetriesPerRequest=null (blocking commands).
 */
export function createRedisClient(url: string, cluster: boolean, forBullmq = false): RedisClient {
  const p = parse(url);
  const common: RedisOptions = {
    username: p.username,
    password: p.password,
    tls: p.tls ? {} : undefined,
    maxRetriesPerRequest: forBullmq ? null : 2,
    enableOfflineQueue: true,
  };
  if (cluster) {
    const opts: ClusterOptions = {
      // ElastiCache: node hostnames must not be re-resolved (TLS cert matches the configuration endpoint)
      dnsLookup: (address, callback) => callback(null, address),
      redisOptions: common,
      slotsRefreshTimeout: 5000,
      enableOfflineQueue: true,
    };
    return new Cluster([{ host: p.host, port: p.port }], opts);
  }
  return new Redis({ ...common, host: p.host, port: p.port, db: p.db });
}
