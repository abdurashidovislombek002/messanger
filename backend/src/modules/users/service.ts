import { callManager } from "../calls/manager.js";
import { toUserDto, type UserDto } from "../messages/types.js";
import { prisma } from "../../db/prisma.js";

export const userSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  createdAt: true
} as const;

export async function getUserById(id: string): Promise<UserDto | null> {
  const user = await prisma.user.findUnique({ where: { id }, select: userSelect });
  return user ? toUserDto(user, callManager.isOnline(user.id)) : null;
}

export async function searchUsers(query: string): Promise<UserDto[]> {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        { displayName: { contains: query, mode: "insensitive" } }
      ]
    },
    select: userSelect,
    orderBy: { username: "asc" },
    take: 20
  });
  return users.map((user) => toUserDto(user, callManager.isOnline(user.id)));
}
