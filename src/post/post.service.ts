import { Injectable } from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdatePostDto } from './dto/update-post.dto';

@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  //_____________ 创建文章 _____________
  async create(dto: CreatePostDto) {
    const post = await this.prisma.post.create({
      data: {
        title: dto.title,
        content: dto.content,
        published: dto.published,
        authorId: dto.authorId,
      },
    });
    return { success: true, data: post };
  }
  //_____________ 查询所有文章（含作者信息） _____________
  async findAll(published?: boolean) {
    const posts = await this.prisma.post.findMany({
      where: published !== undefined ? { published } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });
    return { success: true, data: posts };
  }
  // ─── 查询某用户的所有文章 ───────────────────────────────
  async findByAuthor(authorId: number) {
    const posts = await this.prisma.post.findMany({
      where: { authorId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: posts };
  }
  // ─── 查询单篇文章 ───────────────────────────────────────
  async findOne(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, role: true, email: true } },
      },
    });
    if (!post) {
      return { success: false, message: `文章 ID ${id} 不存在` };
    }
    return { success: true, data: post };
  }
  // ─── 更新文章 ───────────────────────────────────────
  async update(id: number, dto: UpdatePostDto) {
    const post = await this.prisma.post.findUnique({
      where: { id },
    });
    if (!post) {
      return { success: false, message: `文章 ID ${id} 不存在` };
    }
    const updated = await this.prisma.post.update({
      where: { id },
      data: {
        title: dto.title,
        content: dto.content,
        published: dto.published,
      },
    });
    return { success: true, message: `更新成功`, data: updated };
  }
  // ─── 发布文章 ───────────────────────────────────────
  async togglePublish(id: number) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) {
      return { success: false, message: `文章 ID ${id} 不存在` };
    }

    const updated = await this.prisma.post.update({
      where: { id },
      data: { published: !post.published },
    });
    return {
      success: true,
      message: updated.published ? '文章已发布' : '文章已取消发布',
      data: updated,
    };
  }
  // ─── 删除文章 ───────────────────────────────────────────
  async remove(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
    });
    if (!post) {
      return { success: false, message: `文章 ID ${id} 不存在` };
    }

    await this.prisma.post.delete({ where: { id } });
    return { success: true, message: `文章 ID ${id} 已删除` };
  }
}
