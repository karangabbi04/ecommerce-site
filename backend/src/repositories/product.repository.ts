import { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../lib/prisma.js";




class ProductRepository {


   async create( db:PrismaClient | Prisma.TransactionClient,data: {
    name: string;
    slug: string;
    description: string;
    tag: string;
    price: number;
    stock: number;
    categoryId: Prisma.ProductCreateInput['category'];
    status: Prisma.ProductCreateInput['status'];
    images: {
      url: string;
      publicId: string;
    }[];
  }) {
    return db.product.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        tag: data.tag,
        price: data.price,
        stock: data.stock,
        status: data.status,
        imageUrl: data.images[0]?.url,
        category: data.categoryId,
        images: {
          create: data.images.map((image) => ({
            url: image.url,
            publicId: image.publicId,
          })),
        },
      },
      include: {
        images: true,
      },
    });
  }

   /**
   * Find By Slug
   */
  async findbyslug(slug: string) {
    return prisma.product.findUnique({
      where: {
        slug,
      },
    });
  }


  //find many 

  async findMany(args: Prisma.ProductFindManyArgs) {
    return prisma.product.findMany({
      where:{
        status: 'ACTIVE'
      },
      skip: args.skip,
      take: args.take,
      orderBy: args.orderBy,
      include:{
        images: true,
      }
    });
  }

  //count
  async count(where?: Prisma.ProductWhereInput) {
    return prisma.product.count({
      where,
    });
  }
  // find by id
  async findById(id: string) {
    return prisma.product.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        description: true,
        price: true,
        oldPrice: true,
        tag: true,
        stock: true,
        categoryId: true,
        category: {
          select: {
            id: true,
            name: true,
          },
        },
        images: {
          select: {
            url: true,
            publicId: true,
            id: true, 
          },
      }
          },

      // include: {
      //   images: true,
      //   category: {
      //     select: {
      //       name: true,
      //       id: true,
      //     },
      //   },
      // },
    });
  }
 

  //update
  async update(args: Prisma.ProductUpdateArgs) {
    return prisma.product.update(args);
  }

  async updateStatus(id: string, status: Prisma.ProductUpdateInput["status"]) {
    return prisma.product.update({
      where: { id },
      data: { status },
      include: {
        images: true,
        category: {
          select: { id: true, name: true },
        },
      },
    });
  }

  //delete
  async remove(args: Prisma.ProductDeleteArgs) {
    return prisma.product.delete(args);
  }

  async findall(
    where: Prisma.ProductWhereInput = {},
    skip = 0,
    take = 10,
    orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: "desc" }
  ) {
    return prisma.product.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          price: true,
          oldPrice: true,
          stock: true,
          status: true,
          categoryId: true,
          category: {
            select: {
              id: true,
              name: true,
            },
          },
            images: {
              select: {
                url: true,
              },
            },
          },
        orderBy
      
  })
}

  async countAll(where: Prisma.ProductWhereInput = {}) {
    return prisma.product.count({ where });
  }


  async updatePrice(
    db: Prisma.TransactionClient | PrismaClient,
    id: string,
    price: number,
    oldPrice: number,
  ) {
    return db.product.update({
      where: { id },
      data: {
        price,
        oldPrice,
      },
    });
  }


  async pricehistory(db: Prisma.TransactionClient | PrismaClient,productId: string) { 
      return db.priceHistory.findMany({
        where: { productId },
        orderBy: { changedAt: "desc" },
        take: 10,
      });
  }

}


export const productRepository = new ProductRepository();