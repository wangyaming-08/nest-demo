/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  // ───────────── 创建用户 ────────────────
  async create(dto: CreateUserDto) {
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: dto.password,
        role: dto.role ?? 'user',
      },
    });
    return { success: true, data: user };
  }

  // ─── 分页查询用户列表（支持搜索过滤）─────────────────
  async findAll(query: QueryUserDto) {
    // URL 传来的参数都是字符串，这里转成数字并设默认值
    const page = Number(query.page) || 1;
    const pageSize = Number(query.pageSize) || 10;

    // skip：跳过前面多少条记录（分页偏移量）
    // 第 1 页：skip = (1-1) × 10 = 0，从第 1 条开始取
    // 第 2 页：skip = (2-1) × 10 = 10，从第 11 条开始取
    // 第 3 页：skip = (3-1) × 10 = 20，从第 21 条开始取
    const skip = (page - 1) * pageSize;

    // 构建动态过滤条件
    // 使用 Prisma 的 where 对象，只有传了对应参数才加过滤条件
    const where: any = {};

    // name 搜索：模糊匹配，contains 相当于 SQL 的 LIKE '%xxx%'
    // mode: 'insensitive' 表示忽略大小写（PostgreSQL 专用配置）
    if (query.name) {
      where.name = {
        contains: query.name,
        mode: 'insensitive',
      };
    }
    // role 过滤：精确匹配
    if (query.role) {
      where.role = query.role;
    }
    const result = await this.prisma.$transaction(async (tx) => {
      // 第一个查询：统计满足条件的总记录数（用于前端计算总页数）
      // count 不受 skip/take 影响，统计的是全部满足 where 条件的数量
      const total = await tx.user.count({ where });
      // 第二个查询：查询当前页的数据列表
      const list = await tx.user.findMany({
        where,
        skip,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return { total, list };
    });

    // 计算总页数：向上取整
    // 例如 total=25，pageSize=10，则 totalPages = Math.ceil(25/10) = 3
    const totalPages = Math.ceil(result.total / pageSize);

    return {
      list: result.list,
      pagination: {
        page,
        pageSize,
        total: result.total,
        totalPages,
        hasNext: page < totalPages, // 是否有下一页
        hasPrev: page > 1, // 是否有上一页
      },
    };
  }
  // ───────────── 根据用户id查询用户 ────────────────
  async findUserById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        // 联表查询该用户的所有文章
        posts: {
          select: {
            id: true,
            title: true,
            published: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!user) {
      return { success: false, message: `用户 ID ${id} 不存在` };
    }
    return { success: true, data: user || {} };
  }

  // ───────────── 更新用户信息 ────────────────
  async update(id: number, dto: UpdateUserDto) {
    const exists = await this.findOneById(id);
    if (!exists.success) {
      return exists;
    }
    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        role: dto.role,
        password: dto.password,
      },
      select: { id: true, name: true, email: true, role: true },
    });
    return { success: true, data: updatedUser || {} };
  }

  // ───────────── 删除用户信息 ────────────────
  async delete(id: number) {
    const exists = await this.findOneById(id);
    if (!exists.success) {
      return exists;
    }
    await this.prisma.user.delete({ where: { id } });
    return { success: true, message: `用户 ID ${id} 已删除` };
  }

  // ───────────── 用户是否存在 ────────────────
  async findOneById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return { success: false, message: `用户 ID ${id} 不存在` };
    }
    return { success: true, data: user };
  }
}
