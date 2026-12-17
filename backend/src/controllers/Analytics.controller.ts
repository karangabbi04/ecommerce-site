import { Request, Response } from "express";
import { ApiError } from "../utils/apiError";
import { ApiResponse } from "../utils/apiResponse";
import { asyncHandler } from "../utils/asyncHandler";
import { adminService } from "../services/Analytics.service";
import {  analyticsService } from "../services/Analytics.service";
import { z } from "zod";

const paymentFinancialSummaryQuerySchema = z.object({
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
}).refine(
  (query) => Boolean(query.startDate) === Boolean(query.endDate),
  { message: "startDate and endDate must be provided together." },
).refine(
  (query) => !query.startDate || !query.endDate || query.startDate <= query.endDate,
  { message: "startDate must be on or before endDate." },
);



 class AdminController{

   adminLogin = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;

    const admin = await adminService.adminlogin(email,password)

   res.status(200).
  json(new ApiResponse(200, admin, "admin logged in start "));


});


  adminVerify = asyncHandler(async (req: Request, res: Response) => {
  const { email, otp } = req.body;

  const {admin,refreshToken,accessToken} = await adminService.adminLoginVerify(email, otp);

   res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",

  });
  res.cookie("accessToken", accessToken, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
  });

  res.status(200).json(new ApiResponse(200, admin, "OTP verified successfully login sucess full "));

})
///fint total number of order by status and total order count

  orderInfo = asyncHandler(async (req: Request, res: Response) => {


     const orders = await adminService.orderDetail()

      
      res.status(200).json(new ApiResponse(200, orders, "fetch all order succesfully  "));

  })

  allOrders = asyncHandler(async (_req: Request, res: Response) => {
    const orders = await adminService.allOrders();
    res
      .status(200)
      .json(new ApiResponse(200, orders, "Orders fetched successfully"));
  })




    revenueDetail = asyncHandler(async (req: Request, res: Response) => {

      const query = req.query;
        
     const revenue = await analyticsService.revenue(query)

     if(!revenue) {
      throw new ApiError(400,"somthing want wrong to fetch revanue detail")
     }

      
      res.status(200).json(new ApiResponse(200, revenue, "fetch all revanue  succesfully  "));

  })

  paymentFinancialSummary = asyncHandler(async (req: Request, res: Response) => {
    const parsedQuery = paymentFinancialSummaryQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      throw new ApiError(
        400,
        parsedQuery.error.issues[0]?.message ?? "Invalid payment summary date range.",
      );
    }

    const summary = await analyticsService.getPaymentFinancialSummary(parsedQuery.data);
    res.status(200).json(
      new ApiResponse(200, summary, "Payment financial summary fetched successfully."),
    );
  })

 }

 export const adminController = new AdminController()