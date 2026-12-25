import dns from 'node:dns';
import mongoose, { type ConnectOptions } from 'mongoose';

export function ensureDbName(rawDbName?: string): string {
  const trimmed = (rawDbName ?? '').trim();
  return trimmed.length > 0 ? trimmed : 'rockhard';
}

export function resolveDbOptions(dbName: string): ConnectOptions {
  return {
    dbName: ensureDbName(dbName),
    maxPoolSize: 15,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 30_000,
  };
}

export interface DnsFallbackDeps<T> {
  setServers: (servers: string[]) => void;
  retryConnect: () => Promise<T>;
}

export async function applyDnsFallbackIfNeeded<T>(
  error: unknown,
  dnsServers: string[],
  deps: DnsFallbackDeps<T>
): Promise<T> {
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string } | null)?.code;
  const isSrvRefused =
    (code === 'ECONNREFUSED' || msg.includes('ECONNREFUSED') || msg.includes('ETIMEOUT')) &&
    (msg.includes('querySrv') || msg.includes('_mongodb._tcp'));

  if (!isSrvRefused || dnsServers.length === 0) {
    throw error;
  }

  deps.setServers(dnsServers);
  return deps.retryConnect();
}

export async function connectDb(
  uri: string,
  dbName = 'rockhard',
  dnsServers: string[] = ['1.1.1.1', '8.8.8.8']
): Promise<typeof mongoose> {
  if (!uri.trim()) {
    throw new Error('MONGODB_URI is required to connect to isolated RockHard Bot database.');
  }

  const isolatedDbName = ensureDbName(dbName);
  const options = resolveDbOptions(isolatedDbName);

  try {
    return await mongoose.connect(uri, options);
  } catch (err) {
    return applyDnsFallbackIfNeeded(err, dnsServers, {
      setServers: (servers) => dns.setServers(servers),
      retryConnect: () => mongoose.connect(uri, options),
    });
  }
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
