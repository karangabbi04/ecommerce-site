
import { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../../src/lib/prisma.js";
import { check } from "zod";

export class CheckoutRepository {
  static findPendingCheckout(userId: string | undefined, guestId: string | undefined) {
      throw new Error("Method not implemented.");
  }
  static FindCart(userId: string | undefined, guestId: string | undefined) {
      throw new Error("Method not implemented.");
  }
 
  async findCart(
    userId?: string,
    guestId?: string,
    db: PrismaClient | Prisma.TransactionClient = prisma,
  ) {
    return db.cart.findUnique({
      where: userId ? { userId } : { guestId: guestId! },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                price: true,
                stock: true,
              },
            },
          },
        },
      },
    });
  }

  async findPendingCheckout(userId?: string, guestId?: string) {
    return prisma.checkoutSession.findFirst({
      where: {
        ...(userId ? { userId } : { guestId }),
        status: "ACTIVE",
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        items: true,
        address: true,
      },
    });
  }

  async createCheckoutSession(tx: any, data: {
    userId?: string;
    guestId?: string;
    subtotal: number;
    shipping: number;
    tax: number;
    total: number;
    discountAmount?: number;
    expiresAt: Date;
  }) {
    return tx.checkoutSession.create({
      data: {
        userId: data.userId ?? null,
        guestId: data.guestId ?? null,
        subtotal: data.subtotal,
        shipping: data.shipping,
        tax: data.tax,
        total: data.total,
        discountAmount: data.discountAmount ?? 0,
        expiresAt: data.expiresAt,
      },
    });
  }

  async createCheckoutItems(tx: any, data: any[]) {
    return tx.checkoutItem.createMany({
      data,
    });
  }

  async findCheckoutById( db:PrismaClient | Prisma.TransactionClient,id: string) {
    return db.checkoutSession.findUnique({
      where: { id },
      include: {
        items: true,
        address: true,
      },
    });
  }
  async updateAddress(
    checkoutId: string,
    addressId: string
  ) {
    return prisma.checkoutSession.update({
      where: {
        id: checkoutId,
      },
      data: {
        addressId,
      },
    });
  }

  async updatecheckout(checkoutId:string,data:any){
    return prisma.checkoutSession.update({
      where:{
        id:checkoutId,
      },
      data,
    })
  }

  async deletecheckout(checkoutId:string,){
        return prisma.checkoutSession.delete({
          where:{
            id:checkoutId
          }
        })
  }
}


export const checkoutRepository = new CheckoutRepository();