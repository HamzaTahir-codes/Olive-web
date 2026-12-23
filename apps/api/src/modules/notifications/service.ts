import type { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

export async function notify(db: Db, userId: string, type: string, title: string, body: string) {
  return db.notification.create({ data: { userId, type, title, body } });
}

export async function notifyMany(db: Db, rows: { userId: string; type: string; title: string; body: string }[]) {
  if (rows.length === 0) return;
  await db.notification.createMany({ data: rows });
}
