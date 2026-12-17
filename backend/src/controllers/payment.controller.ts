import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/apiResponse.js";
import { ApiError } from "../utils/apiError.js";
import { paymentService ,handlePaymentWebhook} from "../services/payment.service.js";
import { verifyRazorpayWebhook } from "../utils/payment.webhook.js";
import { logger } from "../config/logger.js";

interface RazorpayWebhookEvent {
  event?: unknown;
  payload?: {
    payment?: {
      entity?: {
        id?: unknown;
        order_id?: unknown;
        status?: unknown;
        method?: unknown;
        amount?: unknown;
        currency?: unknown;
        fee?: unknown;
        tax?: unknown;
      };
    };
  };
}

const numericField = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const stringField = (value: unknown) =>
  typeof value === "string" ? value : undefined;


export const verifyPayment = asyncHandler( async (req:Request, res:Response)=>{


     const result =
            await paymentService(
            req.body
            );

             res.status(201).json(
      new ApiResponse(201, result, "Address created successfully")
    );

})

export const webhook = asyncHandler(async (req: Request, res: Response) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new ApiError(400, "Expected a raw JSON webhook body.");
  }

  const signature = req.headers["x-razorpay-signature"];
  if (typeof signature !== "string" || !signature) {
    throw new ApiError(400, "Missing Razorpay signature header.");
  }

  if (!verifyRazorpayWebhook(req.body, signature)) {
    throw new ApiError(400, "Invalid Razorpay webhook signature.");
  }

  let event: RazorpayWebhookEvent;
  try {
    event = JSON.parse(req.body.toString("utf8")) as RazorpayWebhookEvent;
  } catch {
    throw new ApiError(400, "Invalid JSON in Razorpay webhook body.");
  }

  const payment = event.payload?.payment?.entity;
  const amountPaise = numericField(payment?.amount);
  const feePaise = numericField(payment?.fee);
  const taxPaise = numericField(payment?.tax);
  const razorpayEventId = req.headers["x-razorpay-event-id"];

  logger.info(
    {
      razorpayEventId:
        typeof razorpayEventId === "string" ? razorpayEventId : undefined,
      event: stringField(event.event),
      payment: payment
        ? {
            id: stringField(payment.id),
            orderId: stringField(payment.order_id),
            status: stringField(payment.status),
            method: stringField(payment.method),
            currency: stringField(payment.currency),
            amountPaise,
            amountRupees:
              amountPaise === undefined ? undefined : amountPaise / 100,
            feePaise,
            feeRupees: feePaise === undefined ? undefined : feePaise / 100,
            taxPaise,
            taxRupees: taxPaise === undefined ? undefined : taxPaise / 100,
          }
        : undefined,
    },
    "Razorpay webhook received",
  );

  await handlePaymentWebhook(event);

  logger.info(
    {
      razorpayEventId:
        typeof razorpayEventId === "string" ? razorpayEventId : undefined,
      event: stringField(event.event),
    },
    "Razorpay webhook processed",
  );

  res.status(200).json(
    new ApiResponse(200, { received: true }, "Webhook processed successfully."),
  );
});

