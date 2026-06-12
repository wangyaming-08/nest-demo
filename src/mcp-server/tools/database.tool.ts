/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Pool } from 'pg';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

//  MCP Server 是独立进程，需要自己初始化 Prisma
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// 第二步：把 pool 包装成 Prisma 认识的adapter
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

export async function handleDatabaseQuery(args: any): Promise<string> {
  const { name, role, limit = 5 } = args;

  const where: any = {};

  if (name) {
    where.name = { contains: name, mode: 'insensitive' };
  }
  if (role) {
    where.role = role;
  }
  const users = await prisma.user.findMany({
    where,
    take: Math.min(Number(limit), 20),
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      address: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!users.length) {
    return '未找到符合条件的用户';
  }
  // 格式化为易读的文本（LLM 会基于这个文本回答用户）
  const userList = users
    .map(
      (u: any, i) =>
        `${i + 1}. ${u.name}（ID: ${u.id}，邮箱: ${u.email}，角色: ${u.role},地址: ${u.address}，）`,
    )
    .join('\n');

  return `找到 ${users.length} 个用户：\n${userList}`;
}
