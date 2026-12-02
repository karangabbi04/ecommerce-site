import { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { ordercreateInput } from "../types/order.types.js";

class OrderRepository {
  
  getOrderDetails(orderId: string) {
    throw new Error("Method not implemented.");
  }

  async findCheckoutSession(checkoutSessionId: string) {
    return prisma.checkoutSession.findUnique({
      where: {
        id: checkoutSessionId,
      },
      include: {
        items: true,
        address: true,
      },
    });
  }

  async findProducts(productIds: string[]) {
    return prisma.product.findMany({
      where: {
        id: {
          in: productIds,
        },
      },
    });
  }

  async incrementOrderCounter(
    db: Prisma.TransactionClient | PrismaClient
  ) {
    return db.orderCounter.update({
      where: {
        id: 1,
      },
      data: {
        value: {
          increment: 1,
        },
      },
    });
  }

  async createOrder(
    db: Prisma.TransactionClient | PrismaClient,
    data:ordercreateInput
  ) {
    return db.order.create({
      data,
    });
  }

  async createOrderItems(
    db: Prisma.TransactionClient | PrismaClient,
    data: Prisma.OrderItemCreateManyInput[]
  ) {
    return db.orderItem.createMany({
      data,
    });
  }

  async createPayment(
    db: Prisma.TransactionClient | PrismaClient,
    data: Prisma.PaymentCreateInput
  ) {
    return db.payment.create({
      data,
    });
  }

  async updateCheckoutStatus(
    db: Prisma.TransactionClient | PrismaClient,
    checkoutSessionId: string,

  ) {
    return db.checkoutSession.update({
      where: {
        id: checkoutSessionId,
      },
      data: {
      //   status,
      },
    });
  }


  async findOrderQuery(whereClause: any, offset: any, limit: any) {
    return prisma.order.findMany({
      where: whereClause,
      orderBy: {
        createdAt: "desc",
      },
      skip: offset,
      take: limit,
    });
  }


  async countOrders(whereClause: any) {
    return prisma.order.count({
      where: whereClause,
    });
  }

  async findOrdersForUser(userId: string) {
    return prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        currentStatus: true,
        paymentStatus: true,
        total: true,
        createdAt: true,
        items: {
          select: {
            productName: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            product: {
              select: {
                images: {
                  select: { url: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
  }

  async attachGuestOrdersToUser(
    db: Prisma.TransactionClient | PrismaClient,
    email: string,
    userId: string,
  ) {
    return db.order.updateMany({
      where: {
        userId: null,
        customerEmail: {
          equals: email,
          mode: "insensitive",
        },
      },
      data: { userId },
    });
  }


    async findOrderByRazorpayId(RazorId: string) {
      return prisma.payment.findUnique({
        where: {
          razorpayOrderId: RazorId,
        },
        select: {
          razorpayOrderId: true,
          amount: true,
          createdAt: true,
          order: {
            select: {
              id: true,
              orderNumber: true,
              customerName: true,
              customerEmail: true,
              total: true,
              subtotal: true,
              tax: true,
              shipping: true,
              discount: true,
              currentStatus: true,
              paymentStatus: true,
              createdAt: true,
              items: {
                select: {
                  id: true,
                  productName: true,
                  quantity: true,
                  unitPrice: true,
                  totalPrice: true,
                  productId: true,
                  product: {
                    select: {
                      images: {
                        select: { url: true },
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          },
        },
    })
}

    async findorderbyEmail(email:string){
      return prisma.order.findMany({
       where:{
        customerEmail:email
       }
      })
    }


    async emailIsExist(email:string)
    {
      return prisma.order.findFirst({
        where:{
          customerEmail: {
            equals: email,
            mode: "insensitive",
          }
        },
        select:{
          id:true
        }
      })
    }
}
  



export const orderRepository = new OrderRepository();