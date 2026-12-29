import type { Prisma } from '@prisma/client'
import { buildPublishedPostWhere } from '../posts/post-visibility'
import { prisma } from '../../utils/prisma'
import type { ListAdminTagsInput } from './taxonomy.schema'

export function listAdminCategories() {
  return prisma.category.findMany({
    orderBy: [{ sort: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { posts: true } } }
  })
}

export function listPublicCategories() {
  return prisma.category.findMany({
    orderBy: [{ sort: 'asc' }, { id: 'asc' }],
    include: {
      _count: {
        select: {
          posts: {
            where: buildPublishedPostWhere()
          }
        }
      }
    }
  })
}

export async function listAdminTags(input: ListAdminTagsInput) {
  const where: Prisma.TagWhereInput = input.search
    ? {
        OR: [
          { name: { contains: input.search, mode: 'insensitive' } },
          { slug: { contains: input.search, mode: 'insensitive' } }
        ]
      }
    : {}
  const [total, items] = await prisma.$transaction([
    prisma.tag.count({ where }),
    prisma.tag.findMany({
      where,
      orderBy: [{ sort: 'asc' }, { id: 'asc' }],
      skip: (input.page - 1) * input.pageSize,
      take: input.pageSize,
      include: { _count: { select: { posts: true } } }
    })
  ])
  return {
    items,
    pagination: {
      page: input.page,
      pageSize: input.pageSize,
      total,
      hasMore: input.page * input.pageSize < total
    }
  }
}

export function listAllAdminTags() {
  return prisma.tag.findMany({
    orderBy: [{ sort: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { posts: true } } }
  })
}

export function listPublicTags() {
  return prisma.tag.findMany({
    orderBy: [{ sort: 'asc' }, { id: 'asc' }],
    include: {
      _count: {
        select: {
          posts: {
            where: {
              post: buildPublishedPostWhere()
            }
          }
        }
      }
    }
  })
}
