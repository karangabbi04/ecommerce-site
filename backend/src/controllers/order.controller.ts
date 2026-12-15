import { Request,Response } from "express";
import { OrderStatus } from "@prisma/client";
import { z } from "zod";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler";
import { bulkUpdateOrderStatuses, createOrderService , CreateOrderDto,getOrderDetailsByRazorpayId, updateOrderStatus,getFilteredOrders, getOrdersForUser } from "../services/order.service.js";
import { UpdateOrderStatusRequest } from "../types/order.types.js";
import { orderRepository } from "../repositories/order.repository.js";

const bulkUpdateOrderStatusSchema = z.object({
  orderIds: z
    .array(z.string().uuid())
    .min(1)
    .max(100)
    .refine((orderIds) => new Set(orderIds).size === orderIds.length, {
      message: "Selected order IDs must be unique.",
    }),
  status: z.enum(OrderStatus),
  note: z.string().trim().max(500).optional(),
});



export const createOrder = asyncHandler(async (req: Request, res: Response) => {

  console.log(req.params)
  console.log(req.body)
  console.log(req.query)

  const  checkoutSessionId = req.params.id;

  const  userId = req.body?.userId
  const  guestId = req.body?.guestId


if (
  !checkoutSessionId ||
  Array.isArray(checkoutSessionId)
) {
  throw new ApiError(400,"Invalid checkout session id");
}

  const dto: CreateOrderDto ={

    checkoutSessionId,
    userId,
    guestId,
  }

    

    const order = await createOrderService(dto);


     res.status(200).json(new ApiResponse( 200,order,"order  created"));
});



export const updateStatus = asyncHandler(async (req: Request, res: Response) => {

  const id = req.params.id ?? req.body?.orderId ?? req.body?.id;

  if (typeof id !== "string" || !id.trim()) {
    throw new ApiError(400, "Invalid order id");
  }

  const payload: UpdateOrderStatusRequest = req.body;

  if (!payload?.status) {
    throw new ApiError(400, "Status is required");
  }

  const order = await updateOrderStatus(id.trim(), payload);

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  res.status(200).json(new ApiResponse(200, order, "Order status updated"));
});

export const bulkUpdateStatus = asyncHandler(async (req: Request, res: Response) => {
  const parsedBody = bulkUpdateOrderStatusSchema.safeParse(req.body);
  if (!parsedBody.success) {
    throw new ApiError(400, parsedBody.error.issues[0]?.message ?? "Invalid bulk status update.");
  }

  if (!req.user) {
    throw new ApiError(401, "Authentication required");
  }

  const result = await bulkUpdateOrderStatuses(parsedBody.data.orderIds, {
    status: parsedBody.data.status,
    note: parsedBody.data.note,
    updatedBy: req.user.id,
  });

  res.status(200).json(
    new ApiResponse(200, result, `${result.updatedCount} order(s) updated successfully`),
  );
});



export const orderQuery = asyncHandler(async (req: Request, res: Response) => {

     const { status, dateType, startDate, endDate,} = req.query;

      const pageStr = req.query.page as string | undefined;
        const limitStr = req.query.limit as string | undefined;

        // 2. Ab unhe safely number me convert karo
        const page = pageStr ? parseInt(pageStr, 10) : 1;
        const limit = limitStr ? parseInt(limitStr, 10) : 10;

        const result = await getFilteredOrders({
            status,
            dateType,
            startDate,
            endDate,
            page,
            limit
        });

        if (!result) {
            throw new ApiError(404, "No orders found");
        }

        res.status(200).json(new ApiResponse(200, result, "Orders fetched successfully"));


})



export const getOrderByRazorpayOrderId = asyncHandler(async (req: Request, res: Response) => {

  console.log(req.params)


  const RazorId = req.params.RazorId;
  console.log("RazorId", RazorId);

  if (!RazorId || Array.isArray(RazorId)) {
    throw new ApiError(400, "Invalid Razorpay order id");
  }

  const order = await getOrderDetailsByRazorpayId(RazorId);

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  res.status(200).json(new ApiResponse(200, order, "Order fetched successfully"));
})

export const getMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new ApiError(401, "Unauthorized request");
  }
  // const orders =  orderRepository.findorderbyEmail

  const orders = await getOrdersForUser(userId);
  res.status(200).json(new ApiResponse(200, orders, "Your orders fetched successfully"));
});