/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import * as fs from 'fs';
import * as path from 'path';

// 安全根目录（只允许读写这个目录下的文件）
const SAFE_ROOT = process.cwd();
function resolveSafePath(filePath: string): string {
  // 防止路径穿越攻击（如 ../../etc/passwd）
  const resolved = path.resolve(SAFE_ROOT, filePath);
  if (!resolved.startsWith(SAFE_ROOT)) {
    throw new Error(`不允许访问项目目录外的文件：${filePath}`);
  }
  return resolved;
}
function readFile(filePath: string) {
  const stat = fs.statSync(filePath);
  const content = fs.readFileSync(filePath, 'utf-8');
  if (stat.size > 100 * 1024) {
    // 文件超过 100KB，只返回前 2000 字符
    return `文件较大，只返回前 2000 字符：\n\n${content.slice(0, 2000)}\n\n...(文件共 ${stat.size} 字节)`;
  }
  return `文件内容（${filePath}）：\n\n${content}`;
}
function writeFile(fullPath: string, content: string) {
  // 确保目录存在
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  // 追加写入（不覆盖）
  fs.appendFileSync(fullPath, content, 'utf-8');
  return `已成功写入 ${content.length} 个字符到 ${fullPath}`;
}

// eslint-disable-next-line @typescript-eslint/require-await
export async function handleFileOperation(
  operation: 'read' | 'write',
  args: any,
): Promise<string> {
  const { path: filePath, content } = args;
  const fullPath = resolveSafePath(filePath);
  console.error(fullPath);

  if (!fs.existsSync(fullPath)) {
    return `文件不存在：${filePath}`;
  }
  if (operation == 'read') {
    return readFile(fullPath);
  }
  if (operation == 'write') {
    writeFile(fullPath, content);
  }
  return '';
}
